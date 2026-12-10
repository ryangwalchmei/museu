import database from "infra/database";
import email from "infra/email";
import { ForbiddenError, NotFoundError } from "infra/errors";
import webserver from "infra/webserver";
import authorization from "models/authorization";
import auditEvent from "models/audit-event";
import { lockAccessChanges } from "models/authorization/access-control";
import { User } from "models/user/types";
import { ActivationToken } from "./types";

const EXPIRATION_IN_MILLISECONDS = 60 * 15 * 1000;

async function findOneValidById(validationTokenId: string) {
  const token = await runSelectQuery(validationTokenId);
  return token;

  async function runSelectQuery(validationTokenId: string) {
    const results = await database.query({
      text: `
        SELECT
          *
        FROM
          user_activation_tokens
        WHERE
          id = $1
          AND expires_at > NOW()
          AND use_at IS NULL
        LIMIT
          1
        ;`,
      values: [validationTokenId],
    });

    if (results.rowCount == 0) {
      throw new NotFoundError({
        message:
          "O token de ativação utilizado não foi encontrado no sistema ou expirou.",
        action: "Faça um novo cadastro.",
      });
    }

    return results.rows[0];
  }
}

async function create(user: User) {
  const expiresAt = new Date(Date.now() + EXPIRATION_IN_MILLISECONDS);

  const newToken = await runInsertQuery(user.id, expiresAt);
  return newToken;

  async function runInsertQuery(userId: string, expiresAt: Date) {
    const results = await database.query({
      text: `
          INSERT INTO
            user_activation_tokens (user_id, expires_at)
          VALUES
            ($1, $2)
          RETURNING
            *
        ;`,
      values: [userId, expiresAt],
    });
    return results.rows[0] as ActivationToken;
  }
}

async function sendEmailToUser(
  user: { username: string; email: string },
  activationToken: ActivationToken,
) {
  await email.send({
    from: "Gwalchmei <contato@gwalchmei.com.br>",
    to: user.email,
    subject: "Ative seu cadastro!",
    text: `${user.username}, clique no link abaixo para ativar seu cadastro.

${webserver.origin}/cadastro/ativar/${activationToken.id}

Atenciosamente,
Museu`,
  });
}

async function markTokenAsUsed(tokenId: string) {
  const token = await runUpdateQuery(tokenId);
  return token;

  async function runUpdateQuery(tokenId: string) {
    const tokenUpdateResults = await database.query({
      text: `
         UPDATE
            user_activation_tokens
          SET
            use_at = timezone('utc', NOW()),
            updated_at = timezone('utc', NOW())
          WHERE
            id = $1
          RETURNING
            *
        ;`,
      values: [tokenId],
    });
    return tokenUpdateResults.rows[0];
  }
}

async function activatedUserByUserId(userId: string) {
  const activatedUser = await runUpdateQuery(userId);
  return activatedUser;

  async function runUpdateQuery(userId: string) {
    const client = await database.getNewClient();
    try {
      await client.query("BEGIN");
      await lockAccessChanges(client);
      const userResults = await client.query<User>({
        text: `
          SELECT
            *
          FROM
            users
          WHERE
            id = $1
          FOR UPDATE
          ;`,
        values: [userId],
      });
      const userToActivate = userResults.rows[0];

      if (
        !userToActivate ||
        userToActivate.deactivated_at ||
        !authorization.can(userToActivate, "read:activation_token")
      ) {
        throw new ForbiddenError({
          message: "Você não pode mais utilizar tokens de ativaçãos.",
          action: "Entre em contato com o suporte.",
        });
      }
      await client.query({
        text: `
          UPDATE
            users
          SET
            role_id = (SELECT id FROM roles WHERE code = 'standard'),
            excluded_features = ARRAY[]::text[],
            features = ARRAY[]::varchar[],
            updated_at = clock_timestamp()
          WHERE
            id = $1
          ;`,
        values: [userId],
      });
      const activatedUserResults = await client.query<User>({
        text: `
          SELECT
            users.*, effective_user_features(users) AS features
          FROM
            users
          WHERE
            id = $1
          ;`,
        values: [userId],
      });
      const activatedUser = activatedUserResults.rows[0];
      await auditEvent.record(
        client,
        {
          entity_type: "users",
          entity_id: userId,
          action: "update",
          before_data: userToActivate,
          after_data: activatedUser,
        },
        {
          actor_type: "system",
          reason: "Ativação da conta e atribuição do papel padrão.",
        },
      );
      await client.query("COMMIT");
      return activatedUser;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      await client.end();
    }
  }
}

const activation = {
  sendEmailToUser,
  create,
  findOneValidById,
  activatedUserByUserId,
  markTokenAsUsed,
  EXPIRATION_IN_MILLISECONDS,
};

export default activation;
