import { NotFoundError, ValidationError } from "infra/errors";
import { lockAccount, objectInput, transaction } from "./shared";

async function list(token: string | undefined) {
  return transaction(async (client) => {
    const user = await lockAccount(client, token);
    const result = await client.query(
      `SELECT id, created_at, expires_at, last_seen_at, display_name, client_info AS device, (token=$2) AS is_current
       FROM sessions WHERE user_id=$1 AND expires_at > clock_timestamp()
       ORDER BY is_current DESC, created_at DESC, id`,
      [user.id, token],
    );
    return { sessions: result.rows };
  });
}

function validateId(id: unknown): asserts id is string {
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
  )
    throw new ValidationError({ message: "Identificador de sessão inválido." });
}

async function rename(token: string | undefined, id: unknown, input: unknown) {
  validateId(id);
  objectInput(input);
  if (
    Object.keys(input).some((key) => key !== "display_name") ||
    typeof input.display_name !== "string" ||
    input.display_name.trim().length > 80 ||
    /[\u0000-\u001f\u007f]/.test(input.display_name)
  )
    throw new ValidationError({
      message:
        "Informe apenas um nome de até 80 caracteres. Deixe vazio para remover.",
    });
  const name = input.display_name.trim() || null;
  return transaction(async (client) => {
    const user = await lockAccount(client, token);
    const result = await client.query(
      "UPDATE sessions SET display_name=$3 WHERE id=$1 AND user_id=$2 AND expires_at > clock_timestamp() RETURNING id, display_name",
      [id, user.id, name],
    );
    if (!result.rowCount)
      throw new NotFoundError({
        message: "Esta sessão não está mais disponível.",
      });
    return result.rows[0];
  });
}

async function revoke(token: string | undefined, id: unknown) {
  validateId(id);
  return transaction(async (client) => {
    const user = await lockAccount(client, token);
    const result = await client.query(
      `DELETE FROM sessions WHERE id=$1 AND user_id=$2
       AND expires_at > clock_timestamp() RETURNING (token=$3) AS signed_out`,
      [id, user.id, token],
    );
    if (!result.rowCount)
      throw new NotFoundError({
        message: "Esta sessão não está mais disponível.",
      });
    return {
      message: "Sessão encerrada.",
      signed_out: result.rows[0].signed_out as boolean,
    };
  });
}

async function revokeAll(token: string | undefined) {
  return transaction(async (client) => {
    const user = await lockAccount(client, token);
    await client.query("DELETE FROM sessions WHERE user_id=$1", [user.id]);
    return { message: "Todas as sessões foram encerradas.", signed_out: true };
  });
}

const accountSessions = { list, revoke, revokeAll, rename };
export default accountSessions;
