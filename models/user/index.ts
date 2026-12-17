import type { QueryConfig, QueryResult } from "pg";

import { lockAccessChanges } from "models/authorization/access-control";
import auditEvent, { type AuditContext } from "models/audit-event";
import { cpfValidator } from "cpf-cnpj-validator";
import database from "infra/database";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "infra/errors";
import password from "models/password";
import validateFeatures from "./validate-features";

import { CreateUserInput, User } from "./types";

type UserQueryClient = { query(config: QueryConfig): Promise<QueryResult> };

async function listAll() {
  const allUsers = await runSelectAllQuery();
  return allUsers;

  async function runSelectAllQuery() {
    const results = await database.query({
      text: `
        SELECT
          id, username, email, phone, avatar_url, effective_user_features(users) AS features,
          banned_at, deactivated_at, created_at, updated_at
        FROM
          users
        ORDER BY
          username ASC, id ASC
        ;`,
      values: [],
    });

    return results.rows;
  }
}

async function findOneById(id: string) {
  const userFound = await runSelectQuery(id);

  return userFound;

  async function runSelectQuery(id: string) {
    const results = await database.query({
      text: `
        SELECT
          users.*, effective_user_features(users) AS features
        FROM
          users
        WHERE
          id = $1
        LIMIT
          1
        ;`,
      values: [id],
    });

    if (results.rowCount === 0) {
      throw new NotFoundError({
        message: "O id informado não foi encontrado no sistema.",
        action: "Verifique se o id está digitado corretamente.",
      });
    }

    return results.rows[0] as User;
  }
}

async function findOneByUsername(username: CreateUserInput["username"]) {
  const userFound = await runSelectQuery(username);

  return userFound;

  async function runSelectQuery(username: CreateUserInput["username"]) {
    const results = await database.query({
      text: `
        SELECT
          users.*, effective_user_features(users) AS features
        FROM
          users
        WHERE
          LOWER(username) = LOWER($1)
        LIMIT
          1
        ;`,
      values: [username],
    });

    if (results.rowCount === 0) {
      throw new NotFoundError({
        message: "O username informado não foi encontrado no sistema.",
        action: "Verifique se o username está digitado corretamente.",
      });
    }

    return results.rows[0] as User;
  }
}

async function findOneByEmail(email: CreateUserInput["email"]) {
  const userFound = await runSelectQuery(email);

  return userFound;

  async function runSelectQuery(email: CreateUserInput["email"]) {
    const results = await database.query({
      text: `
        SELECT
          users.*, effective_user_features(users) AS features
        FROM
          users
        WHERE
          LOWER(email) = LOWER($1)
        LIMIT
          1
        ;`,
      values: [email],
    });

    if (results.rowCount === 0) {
      throw new NotFoundError({
        message: "O email informado não foi encontrado no sistema.",
        action: "Verifique se o email está digitado corretamente.",
      });
    }

    return results.rows[0];
  }
}

async function create(
  userInputValues: CreateUserInput,
  client?: UserQueryClient,
) {
  if (!userInputValues.username) {
    throw new ValidationError({
      message: "`username` não foi informado.",
      action: "Forneça o campo `username` para realizar esta operação.",
    });
  }
  if (!userInputValues.email) {
    throw new ValidationError({
      message: "Email não foi informado.",
      action: "Forneça um email para realizar esta operação.",
    });
  }

  if (!userInputValues.password) {
    throw new ValidationError({
      message: "Senha não foi informada.",
      action: "Forneça uma senha para realizar esta operação.",
    });
  }

  if (!userInputValues.address) {
    throw new ValidationError({
      message: "Endereço não foi informado.",
      action: "Insira um endereço para realizar esta operação.",
    });
  }

  await validateUniqueUsername(userInputValues.username, client);
  await validateUniqueEmail(userInputValues.email, client);
  await validateUniqueCpf(userInputValues.cpf, client);
  await hashPasswordInObject(userInputValues);
  injectDefaultfeaturesInObject(userInputValues);

  if (userInputValues.username) {
    const usernameRegex = /^[a-zA-Z0-9_]+$/;
    if (!usernameRegex.test(userInputValues.username)) {
      throw new ValidationError({
        message: "O username informado é inválido.",
        action: "Insira um username válido para realizar esta operação.",
      });
    }
  }

  if (userInputValues.cpf) {
    await validateUniqueCpf(userInputValues.cpf, client);
    const isValid = cpfValidator.isValid(userInputValues.cpf);

    if (!isValid) {
      throw new ValidationError({
        message: "O CPF informado é inválido.",
        action: "Insira um CPF válido para realizar esta operação.",
      });
    }
  }

  const newUser = await runInsertQuery(userInputValues);
  return newUser;

  async function runInsertQuery(userInputValues: CreateUserInput) {
    const results = await (client ?? database).query({
      text: `
        INSERT INTO
          users (username, email, password, features, cpf, phone, address, notes, avatar_url)
        VALUES
          ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING
          *
        ;`,
      values: [
        userInputValues.username,
        userInputValues.email,
        userInputValues.password,
        userInputValues.features,
        userInputValues.cpf,
        userInputValues.phone,
        userInputValues.address,
        userInputValues.notes,
        userInputValues.avatar_url,
      ],
    });
    return results.rows[0] as User;
  }

  function injectDefaultfeaturesInObject(userInputValues: CreateUserInput) {
    userInputValues.features = ["read:activation_token"];
  }
}

async function validateUniqueUsername(
  username: CreateUserInput["username"],
  client?: UserQueryClient,
) {
  const results = await (client ?? database).query({
    text: `
      SELECT
        username
      FROM
        users
      WHERE
        LOWER(username) = LOWER($1)
    `,
    values: [username],
  });

  if (results.rows.length > 0) {
    throw new ValidationError({
      message: "O username informado já está sendo utilizado.",
      action: "Utilize outro username para realizar esta operação.",
    });
  }
}

async function validateUniqueEmail(
  email: CreateUserInput["email"],
  client?: UserQueryClient,
) {
  const results = await (client ?? database).query({
    text: `
      SELECT
        email
      FROM
        users
      WHERE
        LOWER(email) = LOWER($1)
      ;`,
    values: [email],
  });

  if (results.rows.length > 0) {
    throw new ValidationError({
      message: "O email informado já está sendo utilizado.",
      action: "Utilize outro email para realizar esta operação.",
    });
  }
}

async function validateUniqueCpf(
  cpf: CreateUserInput["cpf"],
  client?: UserQueryClient,
) {
  if (!cpf) {
    throw new ValidationError({
      message: "CPF não foi informado ou inválido.",
      action: "Insira um CPF válido para realizar esta operação.",
    });
  }
  const results = await (client ?? database).query({
    text: `
      SELECT
        cpf
      FROM
        users
      WHERE
        LOWER(cpf) = LOWER($1)
      ;`,
    values: [cpf],
  });

  if (results.rows.length > 0) {
    throw new ValidationError({
      message: "O CPF informado já está sendo utilizado.",
      action: "Utilize outro CPF para realizar esta operação.",
    });
  }
}

async function hashPasswordInObject(userInputValues: CreateUserInput) {
  const hashedPassword = await password.hash(userInputValues.password);
  userInputValues.password = hashedPassword;
}

async function update(
  username: CreateUserInput["username"],
  userInputValues: CreateUserInput,
  context: AuditContext = { actor_type: "system" },
) {
  if (!userInputValues || Object.keys(userInputValues).length === 0) {
    throw new ValidationError({
      message: "Nenhum dado foi enviado para atualização.",
      action: "Envie pelo menos um dado para atualizar o usuário.",
    });
  }

  const features =
    "features" in userInputValues
      ? validateFeatures(userInputValues.features)
      : null;

  if (userInputValues.email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(userInputValues.email)) {
      throw new ValidationError({
        message: "O email informado é inválido.",
        action: "Insira um email válido para realizar esta operação.",
      });
    }
  }

  if (userInputValues.cpf) {
    await validateUniqueCpf(userInputValues.cpf);
    const isValid = cpfValidator.isValid(userInputValues.cpf);

    if (!isValid) {
      throw new ValidationError({
        message: "O CPF informado é inválido.",
        action: "Insira um CPF válido para realizar esta operação.",
      });
    }
  }

  const currentUser = await findOneByUsername(username);

  if (
    features &&
    (features.includes("banned") ||
      currentUser.features.includes("banned") ||
      currentUser.banned_at)
  ) {
    throw new ValidationError({
      message: "O banimento não pode ser alterado pela edição de features.",
      action: "Utilize a operação específica de banimento de usuários.",
    });
  }

  if (features && currentUser.role_id) {
    throw new ValidationError({
      message: "As permissões deste usuário são controladas pelo papel.",
      action:
        "Altere o papel ou as exclusões individuais pela operação de papéis.",
    });
  }

  if ("username" in userInputValues) {
    await validateUniqueUsername(userInputValues.username);
  }

  if ("email" in userInputValues) {
    await validateUniqueEmail(userInputValues.email);
  }

  if ("password" in userInputValues) {
    await hashPasswordInObject(userInputValues);
  }

  const userWithNewValues = { ...currentUser, ...userInputValues };

  const updatedUser = await runUpdateQuery(userWithNewValues);
  return updatedUser;

  async function runUpdateQuery(
    userWithNewValues: CreateUserInput & { id?: string },
  ) {
    const results = await auditEvent.runMutation(
      "users",
      "update",
      context,
      {
        text: `
        UPDATE
          users
        SET
          username = $2,
          email = $3::varchar,
          email_verified_at = CASE WHEN email IS DISTINCT FROM $3::varchar THEN NULL ELSE email_verified_at END,
          password = $4::varchar,
          updated_at = timezone('utc', now()),
          password_changed_at = CASE
            WHEN password IS DISTINCT FROM $4::varchar
              THEN timezone('utc', now())
            ELSE password_changed_at
          END,
          cpf = $5,
          phone = $6,
          address = $7,
          notes = $8,
          features = COALESCE($9::varchar[], features)
        WHERE
          id = $1
        RETURNING
          *
      `,
        values: [
          userWithNewValues.id,
          userWithNewValues.username,
          userWithNewValues.email,
          userWithNewValues.password,
          userWithNewValues.cpf,
          userWithNewValues.phone,
          userWithNewValues.address,
          userWithNewValues.notes,
          features,
        ],
      },
      currentUser.id,
    );

    return results.rows[0];
  }
}

async function setFeatures(
  userId: string,
  features: string[],
  context: AuditContext = { actor_type: "system" },
) {
  const updatedUser = await runUpdateQuery(userId, features);
  return updatedUser;

  async function runUpdateQuery(userId: string, features: string[]) {
    const results = await auditEvent.runMutation(
      "users",
      "update",
      context,
      {
        text: `
        UPDATE
          users
        SET
          features = $2,
          updated_at = timezone('utc', now())
        WHERE
          id = $1
        RETURNING
          *
      ;`,
        values: [userId, features],
      },
      userId,
    );

    return results.rows[0] as User;
  }
}

async function addFeatures(
  userId: string,
  features: string[],
  context: AuditContext = { actor_type: "system" },
) {
  const currentUser = await findOneById(userId);
  const updatedUser = await runUpdateQuery(currentUser.id, features);
  return updatedUser;

  async function runUpdateQuery(userId: string, features: string[]) {
    const results = await auditEvent.runMutation(
      "users",
      "update",
      context,
      {
        text: `
        UPDATE
          users
        SET
          features = array_cat(features, $2),
          updated_at = timezone('utc', now())
        WHERE
          id = $1
        RETURNING
          *
      ;`,
        values: [userId, features],
      },
      userId,
    );

    return results.rows[0] as User;
  }
}

async function ban(username: string, context: AuditContext) {
  if (typeof username !== "string" || !/^[a-zA-Z0-9_]+$/.test(username)) {
    throw new ValidationError({
      message: "O username informado é inválido.",
      action: "Informe um username válido para realizar esta operação.",
    });
  }

  auditEvent.validateReason(context.reason);

  const bannedUser = await runUpdateQuery(username);
  return bannedUser;

  async function runUpdateQuery(username: string) {
    const client = await database.getNewClient();

    try {
      await client.query("BEGIN");
      await lockAccessChanges(client);
      const results = await client.query<User>({
        text: `
          SELECT
            users.*, effective_user_features(users) AS features
          FROM
            users
          WHERE
            LOWER(username) = LOWER($1)
          FOR UPDATE
          ;`,
        values: [username],
      });
      const currentUser = results.rows[0];

      if (!currentUser) {
        throw new NotFoundError({
          message: "O username informado não foi encontrado no sistema.",
          action: "Verifique se o username está digitado corretamente.",
        });
      }

      const developerRole = currentUser.role_id
        ? (
            await client.query(
              "SELECT id FROM roles WHERE id = $1 AND 'dev' = ANY(features);",
              [currentUser.role_id],
            )
          ).rows[0]
        : null;
      if (
        currentUser.id === context.actor_user_id ||
        currentUser.features.includes("dev") ||
        developerRole
      ) {
        throw new ForbiddenError({
          message: "Não é permitido banir este usuário.",
          action: "Escolha outra conta que não possua a feature dev.",
        });
      }

      if (currentUser.banned_at || currentUser.features.includes("banned")) {
        throw new ConflictError({
          message: "Este usuário já está banido.",
          action: "Consulte a situação atual do usuário.",
        });
      }

      const updated = await client.query<User>({
        text: `
          UPDATE
            users
          SET
            features = array_append(features, 'banned'),
            banned_at = clock_timestamp(),
            banned_by = $2,
            banned_reason = $3,
            updated_at = clock_timestamp()
          WHERE
            id = $1
          RETURNING
            *
          ;`,
        values: [currentUser.id, context.actor_user_id, context.reason!.trim()],
      });
      const bannedUser = {
        ...updated.rows[0],
        features: [
          ...currentUser.features.filter((feature) => feature !== "banned"),
          "banned",
        ],
      };

      await client.query({
        text: `
          DELETE FROM
            sessions
          WHERE
            user_id = $1
          ;`,
        values: [bannedUser.id],
      });
      await auditEvent.record(
        client,
        {
          entity_type: "users",
          entity_id: bannedUser.id,
          action: "update",
          before_data: currentUser,
          after_data: bannedUser,
        },
        context,
      );
      await client.query("COMMIT");

      return bannedUser;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      await client.end();
    }
  }
}

async function unban(username: string, context: AuditContext) {
  if (typeof username !== "string" || !/^[a-zA-Z0-9_]+$/.test(username)) {
    throw new ValidationError({
      message: "O username informado é inválido.",
      action: "Informe um username válido para realizar esta operação.",
    });
  }

  auditEvent.validateReason(context.reason);

  const unbannedUser = await runUpdateQuery(username);
  return unbannedUser;

  async function runUpdateQuery(username: string) {
    const client = await database.getNewClient();

    try {
      await client.query("BEGIN");
      await lockAccessChanges(client);
      const results = await client.query<User>({
        text: `
          SELECT
            users.*, effective_user_features(users) AS features
          FROM
            users
          WHERE
            LOWER(username) = LOWER($1)
          FOR UPDATE
          ;`,
        values: [username],
      });
      const currentUser = results.rows[0];

      if (!currentUser) {
        throw new NotFoundError({
          message: "O username informado não foi encontrado no sistema.",
          action: "Verifique se o username está digitado corretamente.",
        });
      }

      if (!currentUser.banned_at && !currentUser.features.includes("banned")) {
        throw new ConflictError({
          message: "Este usuário não está banido.",
          action: "Consulte a situação atual do usuário.",
        });
      }

      const updated = await client.query<User>({
        text: `
          UPDATE
            users
          SET
            features = array_remove(features, 'banned'),
            banned_at = NULL,
            banned_by = NULL,
            banned_reason = NULL,
            updated_at = clock_timestamp()
          WHERE
            id = $1
          RETURNING
            *
          ;`,
        values: [currentUser.id],
      });
      const unbannedUser = {
        ...updated.rows[0],
        features: currentUser.features.filter(
          (feature) => feature !== "banned",
        ),
      };

      await client.query({
        text: `
          DELETE FROM
            sessions
          WHERE
            user_id = $1
          ;`,
        values: [unbannedUser.id],
      });
      await client.query({
        text: `
          DELETE FROM
            password_reset_tokens
          WHERE
            user_id = $1
          ;`,
        values: [unbannedUser.id],
      });

      await auditEvent.record(
        client,
        {
          entity_type: "users",
          entity_id: unbannedUser.id,
          action: "update",
          before_data: currentUser,
          after_data: unbannedUser,
        },
        context,
      );
      await client.query("COMMIT");

      return unbannedUser;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      await client.end();
    }
  }
}

const user = {
  ban,
  unban,
  create,
  findOneById,
  findOneByUsername,
  findOneByEmail,
  listAll,
  update,
  setFeatures,
  addFeatures,
};

export default user;
