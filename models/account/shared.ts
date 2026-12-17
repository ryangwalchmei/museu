import type { Client } from "pg";
import database from "infra/database";
import { UnauthorizedError, ValidationError } from "infra/errors";
import session from "models/session";
import type { User } from "models/user/types";
import auditEvent from "models/audit-event";

type Input = Record<string, unknown>;

export function objectInput(input: unknown): asserts input is Input {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError({
      message: "Envie um objeto com os dados da conta.",
    });
  }
}

export function active(user: User | undefined): user is User {
  return (
    !!user &&
    !user.banned_at &&
    !user.deactivated_at &&
    !user.features.includes("banned") &&
    !user.features.includes("read:activation_token") &&
    user.features.includes("read:session")
  );
}

export async function transaction<T>(
  operation: (client: Client) => Promise<T>,
) {
  const client = await database.getNewClient();
  try {
    await client.query("BEGIN");
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    if ((error as { code?: string }).code === "23505") {
      throw new ValidationError({
        message: "Este nome de usuário ou e-mail já está em uso.",
      });
    }
    throw error;
  } finally {
    await client.end();
  }
}

export async function lockUser(client: Client, userId: string) {
  const result = await client.query<User>(
    "SELECT users.*, effective_user_features(users) AS features FROM users WHERE id=$1 FOR UPDATE",
    [userId],
  );
  const user = result.rows[0];
  if (!active(user)) throw new UnauthorizedError();
  return user;
}

// Recheck the session after locking the account: a concurrent credential change
// or logout must not leave an already-started mutation authorized.
export async function lockAccount(client: Client, token: string | undefined) {
  const current = await session.findOneValidByToken(token);
  const user = await lockUser(client, current.user_id);
  const valid = await client.query(
    "SELECT id FROM sessions WHERE id=$1 AND expires_at > clock_timestamp() FOR UPDATE",
    [current.id],
  );
  if (!valid.rowCount) throw new UnauthorizedError();
  return user;
}

export async function recordChange(client: Client, before: User, after: User) {
  await auditEvent.record(
    client,
    {
      entity_type: "users",
      entity_id: before.id,
      action: "update",
      before_data: before,
      after_data: after,
    },
    { actor_type: "user", actor_user_id: before.id },
  );
}
