import database from "infra/database";
import email from "infra/email";
import storage from "infra/storage";
import type { ApplicationStatus, DependencyStatus } from "./types";

const DATABASE_TIMEOUTS = {
  connectionTimeoutMillis: 3000,
  query_timeout: 3000,
};
const CACHE_DURATION = 30_000;
let cachedStatus: ApplicationStatus | undefined;
let pendingStatus: Promise<ApplicationStatus> | undefined;

async function getStatus(): Promise<ApplicationStatus> {
  if (
    cachedStatus &&
    Date.now() - Date.parse(cachedStatus.updated_at) < CACHE_DURATION
  ) {
    return cachedStatus;
  }

  if (pendingStatus) return pendingStatus;

  pendingStatus = checkDependencies();
  try {
    cachedStatus = await pendingStatus;
    return cachedStatus;
  } finally {
    pendingStatus = undefined;
  }
}

async function checkDependencies(): Promise<ApplicationStatus> {
  const [databaseStatus, emailStatus, storageStatus] = await Promise.all([
    checkDependency(checkDatabase),
    checkDependency(async () => {
      if (!process.env.EMAIL_SMTP_HOST || !process.env.EMAIL_SMTP_PORT)
        throw new Error();
      await email.verify();
      return { protocol: "SMTP" };
    }),
    checkDependency(async () => {
      if (
        !process.env.STORAGE_BUCKET ||
        !process.env.STORAGE_REGION ||
        !process.env.STORAGE_ACCESS_KEY_ID ||
        !process.env.STORAGE_SECRET_ACCESS_KEY
      )
        throw new Error();
      await storage.verify();
      return { protocol: "S3", region: process.env.STORAGE_REGION };
    }),
  ]);

  return {
    updated_at: new Date().toISOString(),
    status: [databaseStatus, emailStatus, storageStatus].every(
      (item) => item.status === "operational",
    )
      ? "operational"
      : "degraded",
    dependencies: {
      application: {
        status: "operational",
        version: process.version,
        region: process.env.VERCEL_REGION ?? "local",
      },
      database: databaseStatus,
      email: emailStatus,
      storage: storageStatus,
    },
  };
}

async function checkDependency(
  check: () => Promise<Partial<DependencyStatus>>,
): Promise<DependencyStatus> {
  const startedAt = performance.now();
  try {
    const details = await check();
    return {
      ...details,
      status: "operational",
      response_time_ms: Math.round(performance.now() - startedAt),
    };
  } catch {
    // Infrastructure errors can contain credentials or internal addresses.
    return {
      status: "unavailable",
      response_time_ms: Math.round(performance.now() - startedAt),
    };
  }
}

async function checkDatabase() {
  const result = await runSelectQuery();
  return result;

  async function runSelectQuery() {
    const client = await database.getNewClient(DATABASE_TIMEOUTS);
    try {
      const results = await client.query({
        text: `
          SELECT
            current_setting('server_version') AS version,
            current_setting('max_connections')::int AS max_connections,
            (SELECT count(*)::int FROM pg_stat_activity
              WHERE datname = current_database()) AS opened_connections
          ;`,
        values: [],
      });
      return results.rows[0];
    } finally {
      await client.end();
    }
  }
}

// Status must remain readable when authentication or the database is unavailable.
// Never reuse a cached user's permissions alongside the cached health snapshot.
async function findViewer(sessionToken?: string) {
  if (!sessionToken || !/^[a-f0-9]{96}$/.test(sessionToken))
    return { features: [] };

  try {
    return await runSelectQuery(sessionToken);
  } catch {
    return { features: [] };
  }

  async function runSelectQuery(token: string) {
    const client = await database.getNewClient(DATABASE_TIMEOUTS);
    try {
      const results = await client.query({
        text: `
          SELECT
            effective_user_features(users) AS features
          FROM
            sessions
          JOIN
            users ON users.id = sessions.user_id
          WHERE
            sessions.token = $1
            AND sessions.expires_at > NOW()
            AND users.banned_at IS NULL
            AND NOT ('banned' = ANY(users.features))
            AND NOT ('read:activation_token' = ANY(users.features))
            AND users.deactivated_at IS NULL
          LIMIT
            1
          ;`,
        values: [token],
      });
      return results.rows[0] ?? { features: [] };
    } finally {
      await client.end();
    }
  }
}

const status = { getStatus, findViewer };
export default status;
