import crypto from "node:crypto";
import database from "infra/database";
import { Session } from "./types";
import { UnauthorizedError } from "infra/errors";
import type { SessionDevice } from "lib/session-device";

const EXPIRATION_IN_MILLISECONDS = 60 * 60 * 24 * 30 * 1000; // 30 Days

async function findOneValidByToken(sessionToken: Session["token"] | undefined) {
  const sessionFound = await runSelectQuery(sessionToken);

  return sessionFound;

  async function runSelectQuery(sessionToken: Session["token"] | undefined) {
    const results = await database.query({
      text: `
        SELECT
          sessions.*
        FROM
          sessions
        JOIN
          users ON users.id = sessions.user_id
        WHERE
          sessions.token = $1
          AND sessions.expires_at > NOW()
          AND users.banned_at IS NULL
          AND users.deactivated_at IS NULL
          AND NOT ('read:activation_token' = ANY(users.features))
          AND NOT ('banned' = ANY(users.features))
        LIMIT
          1
      ;`,
      values: [sessionToken],
    });

    if (results.rowCount === 0) {
      throw new UnauthorizedError({
        message: "Usuário não possui sessão ativa.",
        action: "Verifique se este usuário está logado e tente novamente.",
      });
    }

    return results.rows[0];
  }
}

async function create(userId: string, device: SessionDevice | null = null) {
  const token = crypto.randomBytes(48).toString("hex");
  const expiresAt = new Date(Date.now() + EXPIRATION_IN_MILLISECONDS);

  const newSession = await runInsertQuery(token, userId, expiresAt);
  return newSession;

  async function runInsertQuery(
    token: Session["token"],
    userId: Session["user_id"],
    expiresAt: Session["expires_at"],
  ) {
    const results = await database.query({
      text: `
        INSERT INTO
          sessions (token, user_id, expires_at, client_info, last_seen_at)
        VALUES
          ($1, $2, $3, $4, clock_timestamp())
        RETURNING
          *
      ;`,
      values: [token, userId, expiresAt, device],
    });

    return results.rows[0] as Session;
  }
}

async function touch(sessionId: string) {
  // At most one write per minute; never renew or recreate a revoked session.
  await database.query({
    text: `UPDATE sessions SET last_seen_at=clock_timestamp()
      WHERE id=$1 AND expires_at > clock_timestamp()
      AND (last_seen_at IS NULL OR last_seen_at < clock_timestamp() - interval '1 minute')`,
    values: [sessionId],
  });
}

async function renew(sessionId: Session["id"]) {
  const expiresAt = new Date(Date.now() + EXPIRATION_IN_MILLISECONDS);

  const renewedSessionObject = await runUpdateQuery(sessionId, expiresAt);
  return renewedSessionObject;

  async function runUpdateQuery(
    sessionId: Session["id"],
    expiresAt: Session["expires_at"],
  ) {
    const results = await database.query({
      text: `
        UPDATE
          sessions
        SET
          expires_at = $2,
          updated_at = NOW()
        WHERE
          id = $1
        RETURNING
          *
        ;`,
      values: [sessionId, expiresAt],
    });

    return results.rows[0];
  }
}

async function expireById(sessionId: Session["id"]): Promise<Session> {
  const expiredSessionObject = await runUpdateQuery(sessionId);
  return expiredSessionObject;

  async function runUpdateQuery(sessionId: Session["id"]) {
    const results = await database.query({
      text: `
        UPDATE
          sessions
        SET
          expires_at = expires_at - interval '1 year',
          updated_at = NOW()
        WHERE
          id = $1
        RETURNING
          *
        ;`,
      values: [sessionId],
    });

    return results.rows[0] as Session;
  }
}

const session = {
  touch,
  create,
  findOneValidByToken,
  renew,
  expireById,
  EXPIRATION_IN_MILLISECONDS,
};

export default session;
