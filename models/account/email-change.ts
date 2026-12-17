import { createHash, randomBytes } from "node:crypto";
import database from "infra/database";
import email from "infra/email";
import webserver from "infra/webserver";
import { NotFoundError, ValidationError } from "infra/errors";
import password from "models/password";
import type { User } from "models/user/types";
import {
  active,
  lockAccount,
  objectInput,
  recordChange,
  transaction,
} from "./shared";

const FROM = "Museu Flora <contato@gwalchmei.com.br>";
// Compare timestamps in PostgreSQL to preserve their full precision.
const validToken = `tokens.used_at IS NULL AND tokens.expires_at > clock_timestamp()
  AND tokens.previous_email = users.email
  AND tokens.created_at >= users.password_changed_at
  AND users.banned_at IS NULL AND users.deactivated_at IS NULL
  AND NOT ('banned' = ANY(users.features))
  AND NOT ('read:activation_token' = ANY(users.features))
  AND 'read:session' = ANY(effective_user_features(users))`;

function invalid(): never {
  throw new NotFoundError({
    message:
      "Este link de confirmação é inválido, expirou ou já foi utilizado.",
    action: "Solicite um novo link em Minha conta.",
  });
}
function hashToken(token: unknown) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) invalid();
  return createHash("sha256").update(token).digest("hex");
}

async function pending(sessionToken: string | undefined) {
  return transaction(async (client) => {
    const user = await lockAccount(client, sessionToken);
    const result = await client.query(
      `SELECT tokens.new_email, tokens.expires_at FROM email_change_tokens tokens
      JOIN users ON users.id=tokens.user_id WHERE tokens.user_id=$1 AND ${validToken}
      ORDER BY tokens.created_at DESC LIMIT 1`,
      [user.id],
    );
    return { pending: result.rows[0] ?? null };
  });
}

async function request(sessionToken: string | undefined, input: unknown) {
  objectInput(input);
  if (
    Object.keys(input).some(
      (key) => !["new_email", "current_password"].includes(key),
    ) ||
    typeof input.new_email !== "string" ||
    input.new_email.trim().length > 254 ||
    !/^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(input.new_email.trim())
  ) {
    throw new ValidationError({ message: "Informe um novo e-mail válido." });
  }
  if (
    typeof input.current_password !== "string" ||
    !input.current_password.length ||
    Buffer.byteLength(input.current_password, "utf8") > 72
  ) {
    throw new ValidationError({ message: "Informe sua senha atual." });
  }
  const newEmail = input.new_email.trim().toLowerCase();
  const currentPassword = input.current_password;
  const result = await transaction(async (client) => {
    const user = await lockAccount(client, sessionToken);
    const attempts = await client.query(
      `SELECT count(*) FROM account_security_attempts
      WHERE user_id=$1 AND action='email_change' AND created_at > clock_timestamp() - interval '15 minutes'`,
      [user.id],
    );
    if (Number(attempts.rows[0].count) >= 5)
      return {
        error:
          "Muitas tentativas. Aguarde 15 minutos antes de tentar novamente.",
      };
    await client.query(
      "INSERT INTO account_security_attempts (user_id, action) VALUES ($1, 'email_change')",
      [user.id],
    );
    // Return validation failures so the rate-limit record is committed, including wrong passwords.
    if (!(await password.compare(currentPassword, user.password)))
      return { error: "A senha atual está incorreta." };
    if (user.email.toLowerCase() === newEmail)
      return { error: "Informe um e-mail diferente do atual." };
    const recent = await client.query(
      "SELECT 1 FROM email_change_tokens WHERE user_id=$1 AND created_at > clock_timestamp() - interval '1 minute' LIMIT 1",
      [user.id],
    );
    if (recent.rowCount)
      return { error: "Aguarde um minuto antes de solicitar outro link." };
    const duplicate = await client.query(
      "SELECT 1 FROM users WHERE lower(email)=$1 AND id<>$2",
      [newEmail, user.id],
    );
    if (duplicate.rowCount)
      return {
        error: "Não foi possível usar este e-mail. Escolha outro endereço.",
      };
    await client.query(
      "UPDATE email_change_tokens SET used_at=clock_timestamp() WHERE user_id=$1 AND used_at IS NULL",
      [user.id],
    );
    const token = randomBytes(32).toString("hex");
    const inserted = await client.query(
      `INSERT INTO email_change_tokens (user_id, token_hash, previous_email, new_email, expires_at)
      VALUES ($1, $2, $3, $4, clock_timestamp() + interval '15 minutes') RETURNING id, new_email, expires_at`,
      [user.id, hashToken(token), user.email, newEmail],
    );
    return { delivery: { ...inserted.rows[0], token } };
  });
  if (result.error) throw new ValidationError({ message: result.error });
  const delivery = result.delivery!;
  try {
    await email.send({
      from: FROM,
      to: delivery.new_email,
      subject: "Confirme seu novo e-mail | Museu Flora",
      text: `Recebemos uma solicitação para usar este e-mail na sua conta do Museu Flora.\n\nAbra o link abaixo e confirme a alteração em até 15 minutos:\n\n${webserver.origin}/auth/confirmar-email#token=${delivery.token}\n\nSeu endereço atual continua valendo até a confirmação. Após confirmar, será necessário entrar novamente em todos os dispositivos.\n\nSe você não solicitou a mudança, ignore esta mensagem.\n\nMuseu Flora`,
    });
  } catch {
    await database.query({
      text: "UPDATE email_change_tokens SET used_at=clock_timestamp() WHERE id=$1 AND used_at IS NULL",
      values: [delivery.id],
    });
    throw new ValidationError({
      message:
        "Não foi possível enviar o e-mail. Aguarde um minuto e tente novamente.",
    });
  }
  return {
    pending: { new_email: delivery.new_email, expires_at: delivery.expires_at },
  };
}

async function cancel(sessionToken: string | undefined) {
  await transaction(async (client) => {
    const user = await lockAccount(client, sessionToken);
    await client.query(
      "UPDATE email_change_tokens SET used_at=clock_timestamp() WHERE user_id=$1 AND used_at IS NULL",
      [user.id],
    );
  });
  return { pending: null };
}

async function validate(token: unknown) {
  const hash = hashToken(token);
  const result = await database.query({
    text: `SELECT tokens.new_email, tokens.expires_at FROM email_change_tokens tokens
    JOIN users ON users.id=tokens.user_id WHERE tokens.token_hash=$1 AND ${validToken}`,
    values: [hash],
  });
  if (!result.rowCount) invalid();
  return result.rows[0] as { new_email: string; expires_at: Date };
}

async function confirm(token: unknown) {
  const hash = hashToken(token);
  const recipients = await transaction(async (client) => {
    const found = await client.query(
      "SELECT user_id FROM email_change_tokens WHERE token_hash=$1",
      [hash],
    );
    if (!found.rowCount) invalid();
    // Match the user-first locking order used by issuance, cancellation and password resets.
    const users = await client.query<User>(
      "SELECT users.*, effective_user_features(users) AS features FROM users WHERE id=$1 FOR UPDATE",
      [found.rows[0].user_id],
    );
    const before = users.rows[0];
    if (!active(before)) invalid();
    const tokens = await client.query(
      `SELECT tokens.* FROM email_change_tokens tokens
      JOIN users ON users.id=tokens.user_id WHERE tokens.token_hash=$1 AND ${validToken} FOR UPDATE OF tokens`,
      [hash],
    );
    if (!tokens.rowCount) invalid();
    const change = tokens.rows[0];
    const duplicate = await client.query(
      "SELECT 1 FROM users WHERE lower(email)=lower($1) AND id<>$2",
      [change.new_email, before.id],
    );
    if (duplicate.rowCount)
      throw new ValidationError({
        message:
          "Este endereço não está mais disponível. Solicite a alteração para outro e-mail em Minha conta.",
      });
    const updated = await client.query<User>(
      "UPDATE users SET email=$2, email_verified_at=clock_timestamp(), updated_at=clock_timestamp() WHERE id=$1 RETURNING *",
      [before.id, change.new_email],
    );
    await client.query(
      "UPDATE email_change_tokens SET used_at=clock_timestamp() WHERE user_id=$1 AND used_at IS NULL",
      [before.id],
    );
    // A recovery link sent to the former mailbox must no longer control the account.
    await client.query(
      "UPDATE password_reset_tokens SET used_at=clock_timestamp() WHERE user_id=$1 AND used_at IS NULL",
      [before.id],
    );
    await client.query("DELETE FROM sessions WHERE user_id=$1", [before.id]);
    await recordChange(client, before, updated.rows[0]);
    return [before.email, change.new_email] as string[];
  });
  const notices = await Promise.allSettled(
    recipients.map((to) =>
      email.send({
        from: FROM,
        to,
        subject: "Seu e-mail foi alterado | Museu Flora",
        text: "O e-mail da sua conta no Museu Flora foi alterado. As sessões anteriores foram encerradas.\n\nSe você não reconhece esta alteração, entre em contato com o museu pelo endereço contato@gwalchmei.com.br.\n\nMuseu Flora",
      }),
    ),
  );
  const noticeSent = notices.every((result) => result.status === "fulfilled");
  if (!noticeSent)
    console.error("Falha na entrega do aviso de alteração de e-mail.");
  return {
    message: "E-mail confirmado. Entre novamente com seu novo endereço.",
    notice_sent: noticeSent,
  };
}

const emailChange = { pending, request, cancel, validate, confirm };
export default emailChange;
