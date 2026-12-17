import { createHash, randomBytes } from "node:crypto";
import database from "infra/database";
import email from "infra/email";
import webserver from "infra/webserver";
import { NotFoundError, ValidationError } from "infra/errors";
import password from "models/password";
import type { User } from "models/user/types";
import type { RequestResetInput, ResetPasswordInput } from "./types";
import { recordChange } from "models/account/shared";
import { sendPasswordChangedNotice } from "models/account/security-notice";

const EXPIRATION_IN_MILLISECONDS = 15 * 60 * 1000;
const REQUEST_MESSAGE =
  "Se este e-mail estiver associado a uma conta habilitada, você receberá um link para redefinir sua senha.";

async function requestReset(input: RequestResetInput) {
  if (
    typeof input?.email !== "string" ||
    input.email.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())
  ) {
    throw new ValidationError({
      message: "O e-mail informado é inválido.",
      action: "Informe um e-mail válido para recuperar sua senha.",
    });
  }

  const delivery = await runInsertQuery(input.email.trim());

  if (delivery) {
    try {
      await email.send({
        from: "Museu Flora <contato@gwalchmei.com.br>",
        to: delivery.user.email,
        subject: "Redefina sua senha | Museu Flora",
        text: `Olá, ${delivery.user.username}.\n\nRecebemos uma solicitação para redefinir sua senha. Acesse o link abaixo em até 15 minutos:\n\n${webserver.origin}/auth/redefinir-senha#token=${delivery.token}\n\nSe você não solicitou esta alteração, ignore este e-mail. Sua senha permanece a mesma.\n\nMuseu Flora`,
      });
    } catch {
      // Keep the public result identical for registered and unknown addresses.
      // Never log the address, password or reset token.
      console.error("Password reset email delivery failed.");
      await runDeleteQuery(delivery.id);
    }
  }

  return { message: REQUEST_MESSAGE };

  async function runDeleteQuery(id: string) {
    await database.query({
      text: `
        DELETE FROM
          password_reset_tokens
        WHERE
          id = $1
        ;`,
      values: [id],
    });
  }

  async function runInsertQuery(emailAddress: string) {
    const client = await database.getNewClient();
    let delivery: { user: User; token: string; id: string } | undefined;

    try {
      await client.query("BEGIN");
      const result = await client.query<User>({
        text: `
          SELECT
            users.*, effective_user_features(users) AS features
          FROM
            users
          WHERE
            LOWER(email) = LOWER($1)
          FOR UPDATE
          ;`,
        values: [emailAddress],
      });
      const user = result.rows[0];

      if (user && eligible(user)) {
        // Preserve throttling even when SMTP fails and its unusable token is removed.
        const recent = await client.query({
          text: `SELECT count(*) AS total,
            count(*) FILTER (WHERE created_at > clock_timestamp() - interval '1 minute') AS recent
            FROM account_security_attempts WHERE user_id=$1 AND action='password_reset'
            AND created_at > clock_timestamp() - interval '15 minutes'`,
          values: [user.id],
        });
        if (
          Number(recent.rows[0].recent) === 0 &&
          Number(recent.rows[0].total) < 5
        ) {
          await client.query(
            "INSERT INTO account_security_attempts (user_id, action) VALUES ($1, 'password_reset')",
            [user.id],
          );
          const token = randomBytes(32).toString("hex");
          const inserted = await client.query({
            text: `
              INSERT INTO
                password_reset_tokens (user_id, token_hash, expires_at, created_at)
              VALUES
                ($1, $2, $3, clock_timestamp())
              RETURNING
                id
              ;`,
            values: [
              user.id,
              hashToken(token),
              new Date(Date.now() + EXPIRATION_IN_MILLISECONDS),
            ],
          });
          delivery = { user, token, id: inserted.rows[0].id };
        }
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      await client.end();
    }

    return delivery;
  }
}

async function validate(token: unknown) {
  const tokenHash = hashToken(token);
  await runSelectQuery(tokenHash);

  return { valid: true };

  async function runSelectQuery(tokenHash: string) {
    const results = await database.query({
      text: `
        SELECT
          tokens.id
        FROM
          password_reset_tokens tokens
        JOIN
          users ON users.id = tokens.user_id
        WHERE
          tokens.token_hash = $1
          AND tokens.used_at IS NULL
          AND tokens.expires_at > now()
          AND tokens.created_at >= users.password_changed_at
          AND users.banned_at IS NULL
          AND NOT ('banned' = ANY(users.features))
          AND NOT ('read:activation_token' = ANY(effective_user_features(users)))
          AND users.deactivated_at IS NULL
          AND 'create:session' = ANY(effective_user_features(users))
        ;`,
      values: [tokenHash],
    });

    if (results.rowCount === 0) {
      invalidToken();
    }
  }
}

async function reset(input: ResetPasswordInput) {
  const tokenHash = hashToken(input?.token);

  if (
    typeof input?.password !== "string" ||
    !input.password.length ||
    Buffer.byteLength(input.password, "utf8") > 72
  ) {
    throw new ValidationError({
      message: "A nova senha é inválida.",
      action: "Informe uma senha mais curta, sem deixá-la vazia.",
    });
  }

  if (input.password !== input.password_confirmation) {
    throw new ValidationError({
      message: "As senhas não coincidem.",
      action: "Digite a mesma senha nos dois campos.",
    });
  }

  const recipient = await runUpdateQuery(tokenHash, input.password);
  const noticeSent = await sendPasswordChangedNotice(recipient);

  return {
    message: "Senha redefinida com sucesso. Entre com sua nova senha.",
    notice_sent: noticeSent,
  };

  async function runUpdateQuery(tokenHash: string, newPassword: string) {
    const client = await database.getNewClient();

    try {
      await client.query("BEGIN");
      const found = await client.query({
        text: `
          SELECT
            user_id
          FROM
            password_reset_tokens
          WHERE
            token_hash = $1
          ;`,
        values: [tokenHash],
      });
      if (!found.rowCount) {
        invalidToken();
      }

      // Lock the account first, just like issuance, then verify the token again.
      const users = await client.query<User>({
        text: `
          SELECT
            users.*, effective_user_features(users) AS features
          FROM
            users
          WHERE
            id = $1
          FOR UPDATE
          ;`,
        values: [found.rows[0].user_id],
      });
      const user = users.rows[0];
      if (!user || !eligible(user)) {
        invalidToken();
      }

      const tokens = await client.query({
        text: `
          SELECT
            id
          FROM
            password_reset_tokens
          WHERE
            token_hash = $1
            AND used_at IS NULL
            AND expires_at > clock_timestamp()
            AND created_at >= (SELECT password_changed_at FROM users WHERE id=$2)
          FOR UPDATE
          ;`,
        values: [tokenHash, user.id],
      });
      if (!tokens.rowCount) {
        invalidToken();
      }

      const hashed = await password.hash(newPassword);
      const updated = await client.query<User>({
        text: `
          UPDATE
            users
          SET
            password = $2,
            password_changed_at = clock_timestamp(),
            updated_at = clock_timestamp()
          WHERE
            id = $1
          RETURNING *
          ;`,
        values: [user.id, hashed],
      });
      await client.query({
        text: `
          UPDATE
            password_reset_tokens
          SET
            used_at = clock_timestamp()
          WHERE
            user_id = $1
            AND used_at IS NULL
          ;`,
        values: [user.id],
      });
      await client.query({
        text: `
          DELETE FROM
            sessions
          WHERE
            user_id = $1
          ;`,
        values: [user.id],
      });
      await client.query(
        "UPDATE email_change_tokens SET used_at=clock_timestamp() WHERE user_id=$1 AND used_at IS NULL",
        [user.id],
      );
      await recordChange(client, user, updated.rows[0]);
      await client.query("COMMIT");
      return user.email;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      await client.end();
    }
  }
}

function invalidToken(): never {
  throw new NotFoundError({
    message:
      "Este link de recuperação é inválido, expirou ou já foi utilizado.",
    action: "Solicite um novo link de recuperação de senha.",
  });
}

function hashToken(token: unknown) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) {
    invalidToken();
  }

  return createHash("sha256").update(token).digest("hex");
}

function eligible(user: User) {
  return (
    !user.banned_at &&
    !user.features.includes("banned") &&
    !user.features.includes("read:activation_token") &&
    !user.deactivated_at &&
    user.features.includes("create:session")
  );
}

const passwordReset = {
  requestReset,
  validate,
  reset,
  EXPIRATION_IN_MILLISECONDS,
};

export default passwordReset;
