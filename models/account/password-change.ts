import email from "infra/email";
import { ValidationError } from "infra/errors";
import password from "models/password";
import type { User } from "models/user/types";
import { lockAccount, objectInput, recordChange, transaction } from "./shared";

async function change(sessionToken: string | undefined, input: unknown) {
  objectInput(input);
  if (
    Object.keys(input).some(
      (key) =>
        !["current_password", "new_password", "password_confirmation"].includes(
          key,
        ),
    )
  ) {
    throw new ValidationError({
      message: "Envie apenas a senha atual, a nova senha e sua confirmação.",
    });
  }
  // Keep the existing bcrypt limit; never silently truncate or trim a password.
  for (const field of [
    "current_password",
    "new_password",
    "password_confirmation",
  ] as const) {
    if (
      typeof input[field] !== "string" ||
      !input[field].length ||
      Buffer.byteLength(input[field], "utf8") > 72
    ) {
      throw new ValidationError({
        message:
          field === "current_password"
            ? "Informe sua senha atual."
            : "Preencha e confirme uma nova senha de até 72 caracteres. Acentos e símbolos podem reduzir esse limite.",
      });
    }
  }
  const currentPassword = input.current_password as string;
  const newPassword = input.new_password as string;
  if (newPassword !== input.password_confirmation)
    throw new ValidationError({
      message: "As senhas não coincidem. Confira a confirmação da nova senha.",
    });

  const result = await transaction(async (client) => {
    const before = await lockAccount(client, sessionToken);
    const attempts = await client.query(
      `SELECT count(*) FROM account_security_attempts
      WHERE user_id=$1 AND action='password_change' AND created_at > clock_timestamp() - interval '15 minutes'`,
      [before.id],
    );
    if (Number(attempts.rows[0].count) >= 5)
      return {
        error:
          "Muitas tentativas. Aguarde 15 minutos antes de tentar novamente.",
      };
    await client.query(
      "INSERT INTO account_security_attempts (user_id, action) VALUES ($1, 'password_change')",
      [before.id],
    );
    // Commit failed attempts as well, so an incorrect password cannot bypass the limit.
    if (!(await password.compare(currentPassword, before.password)))
      return { error: "A senha atual está incorreta." };
    if (await password.compare(newPassword, before.password))
      return { error: "Escolha uma senha diferente da atual." };
    const hash = await password.hash(newPassword);
    const updated = await client.query<User>(
      `UPDATE users SET password=$2, password_changed_at=clock_timestamp(),
      updated_at=clock_timestamp() WHERE id=$1 RETURNING *`,
      [before.id, hash],
    );
    await client.query(
      "UPDATE password_reset_tokens SET used_at=clock_timestamp() WHERE user_id=$1 AND used_at IS NULL",
      [before.id],
    );
    await client.query(
      "UPDATE email_change_tokens SET used_at=clock_timestamp() WHERE user_id=$1 AND used_at IS NULL",
      [before.id],
    );
    await client.query("DELETE FROM sessions WHERE user_id=$1", [before.id]);
    await recordChange(client, before, updated.rows[0]);
    return { recipient: before.email };
  });
  if (result.error) throw new ValidationError({ message: result.error });
  // Delivery failure must not roll back a committed password change.
  let noticeSent = true;
  try {
    await email.send({
      from: "Museu Flora <contato@gwalchmei.com.br>",
      to: result.recipient,
      subject: "Sua senha foi alterada | Museu Flora",
      text: "A senha da sua conta no Museu Flora foi alterada. Todas as sessões anteriores foram encerradas.\n\nSe você não reconhece esta alteração, recupere sua senha pelo site do museu ou entre em contato pelo endereço contato@gwalchmei.com.br.\n\nMuseu Flora",
    });
  } catch {
    noticeSent = false;
    console.error("Falha na entrega do aviso de alteração de senha.");
  }
  return {
    message: "Senha alterada. Entre novamente com sua nova senha.",
    notice_sent: noticeSent,
  };
}

const passwordChange = { change };
export default passwordChange;
