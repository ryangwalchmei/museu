import {
  lockAccessChanges,
  countAccessManagers,
  ensureAccessManagerRemains,
} from "models/authorization/access-control";
import type { Client } from "pg";
import database from "infra/database";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "infra/errors";
import auditEvent, { type AuditContext } from "models/audit-event";
import authorization from "models/authorization";
import {
  featureCatalog,
  type FeatureCode,
} from "models/authorization/feature-catalog";
import validateFeatures from "models/user/validate-features";
import type { User } from "models/user/types";

export interface Role {
  id: string;
  code: "standard" | "administrator" | "developer" | null;
  name: string;
  description: string | null;
  features: string[];
  is_system: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface CreateRoleInput {
  name: string;
  description?: string | null;
  features: string[];
}

export type UpdateRoleInput = Partial<CreateRoleInput>;

async function listAll() {
  const rolesFound = await runSelectAllQuery();
  return rolesFound;

  async function runSelectAllQuery() {
    const results = await database.query<Role>({
      text: `
        SELECT
          *
        FROM
          roles
        ORDER BY
          is_system DESC, name ASC, id ASC
        ;`,
      values: [],
    });
    return results.rows;
  }
}

async function findOneById(id: string) {
  validateId(id);

  const roleFound = await runSelectQuery(id);
  return roleFound;

  async function runSelectQuery(id: string) {
    const results = await database.query<Role>({
      text: `
        SELECT
          *
        FROM
          roles
        WHERE
          id = $1
        ;`,
      values: [id],
    });

    if (results.rowCount === 0) {
      throw roleNotFound();
    }

    return results.rows[0];
  }
}

async function create(input: CreateRoleInput, context: AuditContext) {
  validateInput(input, true);
  auditEvent.validateReason(context.reason);

  const createdRole = await runInsertQuery();
  return createdRole;

  async function runInsertQuery() {
    const client = await database.getNewClient();
    try {
      await client.query("BEGIN");
      await lockAccessChanges(client);
      const actor = await findActor(client, context, "create:roles");
      const features = validateFeatures(input.features);
      validateDelegation(actor, features);
      const result = await client.query<Role>({
        text: `
          INSERT INTO
            roles (name, description, features)
          VALUES
            ($1, $2, $3)
          RETURNING
            *
          ;`,
        values: [
          input.name.trim(),
          input.description?.trim() || null,
          features,
        ],
      });
      const created = result.rows[0];
      await auditEvent.record(
        client,
        {
          entity_type: "roles",
          entity_id: created.id,
          action: "create",
          after_data: created,
        },
        context,
      );
      await client.query("COMMIT");
      return created;
    } catch (error) {
      await client.query("ROLLBACK");
      handleDatabaseError(error);
    } finally {
      await client.end();
    }
  }
}

async function update(
  id: string,
  input: UpdateRoleInput,
  context: AuditContext,
) {
  validateId(id);
  validateInput(input, false);
  auditEvent.validateReason(context.reason);

  const updatedRole = await runUpdateQuery();
  return updatedRole;

  async function runUpdateQuery() {
    const client = await database.getNewClient();
    try {
      await client.query("BEGIN");
      await lockAccessChanges(client);
      const actor = await findActor(client, context, "update:roles");
      const managerCount = await countAccessManagers(client);
      const assignedUsers = await client.query<User>({
        text: `
          SELECT
            users.*, effective_user_features(users) AS features
          FROM
            users
          WHERE
            role_id = $1
          ORDER BY
            id
          FOR UPDATE
          ;`,
        values: [id],
      });
      const result = await client.query<Role>({
        text: `
          SELECT
            *
          FROM
            roles
          WHERE
            id = $1
          FOR UPDATE
          ;`,
        values: [id],
      });
      const current = result.rows[0];
      if (!current) throw roleNotFound();
      if (current.is_system && !actor.features.includes("dev")) {
        throw new ForbiddenError({
          message: "Somente desenvolvedores podem editar papéis do sistema.",
          action: "Solicite a alteração a um desenvolvedor autorizado.",
        });
      }
      // Validate both versions: removing technical features must not allow taking over a protected role.
      validateDelegation(actor, current.features);
      const features =
        input.features === undefined
          ? current.features
          : validateFeatures(input.features);
      validateDelegation(actor, features);
      if (
        current.code === "developer" &&
        ![
          "dev",
          "read:roles",
          "create:roles",
          "update:roles",
          "assign:roles",
          "create:session",
          "read:session",
        ].every((feature) => features.includes(feature))
      ) {
        throw new ValidationError({
          message:
            "O papel Desenvolvedor deve preservar suas permissões de gerenciamento.",
          action:
            "Mantenha dev, read:roles, create:roles, update:roles, assign:roles, create:session e read:session.",
        });
      }
      if (
        current.code !== "developer" &&
        current.is_system &&
        features.some(
          (feature) =>
            featureCatalog[feature as FeatureCode].kind === "technical",
        )
      ) {
        throw new ValidationError({
          message:
            "Este papel do sistema não pode receber permissões técnicas.",
          action: "Reserve as permissões técnicas ao papel Desenvolvedor.",
        });
      }
      const updated = await client.query<Role>({
        text: `
          UPDATE
            roles
          SET
            name = $2,
            description = $3,
            features = $4,
            updated_at = clock_timestamp()
          WHERE
            id = $1
          RETURNING
            *
          ;`,
        values: [
          id,
          input.name?.trim() ?? current.name,
          input.description === undefined
            ? current.description
            : input.description?.trim() || null,
          features,
        ],
      });
      await auditEvent.record(
        client,
        {
          entity_type: "roles",
          entity_id: id,
          action: "update",
          before_data: current,
          after_data: updated.rows[0],
        },
        context,
      );
      for (const before of assignedUsers.rows) {
        const userResults = await client.query<User>({
          text: `
            SELECT
              users.*, effective_user_features(users) AS features
            FROM
              users
            WHERE
              id = $1
            ;`,
          values: [before.id],
        });
        const after = userResults.rows[0];
        if (JSON.stringify(before.features) === JSON.stringify(after.features))
          continue;
        await client.query({
          text: `
            UPDATE
              users
            SET
              updated_at = clock_timestamp()
            WHERE
              id = $1
            ;`,
          values: [before.id],
        });
        await auditEvent.record(
          client,
          {
            entity_type: "users",
            entity_id: before.id,
            action: "update",
            before_data: before,
            after_data: after,
          },
          context,
        );
      }
      await ensureAccessManagerRemains(client, managerCount);
      await client.query("COMMIT");
      return updated.rows[0];
    } catch (error) {
      await client.query("ROLLBACK");
      handleDatabaseError(error);
    } finally {
      await client.end();
    }
  }
}

export async function findActor(
  client: Client,
  context: AuditContext,
  feature: string,
) {
  if (context.actor_type !== "user" || !context.actor_user_id) {
    throw new ForbiddenError({
      message: "Responsável pela alteração não identificado.",
      action: "Utilize uma conta autorizada para gerenciar papéis.",
    });
  }
  const result = await client.query<User>({
    text: `
      SELECT
        users.*, effective_user_features(users) AS features
      FROM
        users
      WHERE
        id = $1
      FOR SHARE
      ;`,
    values: [context.actor_user_id],
  });
  const actor = result.rows[0];
  if (
    !actor ||
    actor.deactivated_at ||
    actor.features.includes("read:activation_token") ||
    !authorization.can(actor, feature)
  ) {
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: `Verifique se seu usuário possui a feature "${feature}".`,
    });
  }
  return actor;
}

export function validateDelegation(actor: User, features: string[]) {
  for (const feature of features) {
    const definition = featureCatalog[feature as FeatureCode];
    if (!definition || definition.kind === "system") {
      throw new ValidationError({
        message: "Features de controle do sistema não podem integrar papéis.",
        action:
          "Remova as features de banimento, ativação ou controle interno da lista.",
      });
    }
    if (definition.kind === "technical" && !actor.features.includes("dev")) {
      throw new ForbiddenError({
        message: "Somente desenvolvedores podem gerenciar permissões técnicas.",
        action: "Solicite a alteração a um desenvolvedor autorizado.",
      });
    }
    if (!actor.features.includes(feature)) {
      throw new ForbiddenError({
        message: "Você não pode gerenciar permissões que não possui.",
        action: "Utilize apenas features incluídas nas suas permissões atuais.",
      });
    }
  }
}

function validateInput(input: UpdateRoleInput, creating: boolean) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError({
      message: "Dados do papel inválidos.",
      action: "Informe um objeto com os dados do papel.",
    });
  }
  if (creating || input.name !== undefined) {
    if (
      typeof input.name !== "string" ||
      !input.name.trim() ||
      input.name.trim().length > 100
    ) {
      throw new ValidationError({
        message: "Nome do papel inválido.",
        action: "Informe um nome entre 1 e 100 caracteres.",
      });
    }
  }
  if (
    input.description !== undefined &&
    input.description !== null &&
    (typeof input.description !== "string" || input.description.length > 2000)
  ) {
    throw new ValidationError({
      message: "Descrição do papel inválida.",
      action: "Informe um texto de até 2000 caracteres ou null.",
    });
  }
  if (creating || input.features !== undefined)
    validateFeatures(input.features);
  if (
    !creating &&
    input.name === undefined &&
    input.description === undefined &&
    input.features === undefined
  ) {
    throw new ValidationError({
      message: "Nenhuma alteração informada.",
      action: "Informe nome, descrição ou features para atualizar o papel.",
    });
  }
}

export function validateId(id: string) {
  if (
    typeof id !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    throw new ValidationError({
      message: "Identificador do papel inválido.",
      action: "Informe um UUID válido para o papel.",
    });
  }
}

function roleNotFound() {
  return new NotFoundError({
    message: "Papel não encontrado.",
    action: "Verifique se o identificador do papel está correto.",
  });
}

function handleDatabaseError(error: unknown): never {
  if ((error as { code?: string })?.code === "23505") {
    throw new ConflictError({
      message: "Já existe um papel com este nome.",
      action: "Informe um nome diferente para o papel.",
    });
  }
  throw error;
}

const role = { listAll, findOneById, create, update };
export default role;
