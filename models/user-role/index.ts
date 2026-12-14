import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import auditEvent, { type AuditContext } from "models/audit-event";
import {
  lockAccessChanges,
  countAccessManagers,
  ensureAccessManagerRemains,
} from "models/authorization/access-control";
import {
  featureCatalog,
  type FeatureCode,
} from "models/authorization/feature-catalog";
import {
  findActor,
  validateDelegation,
  validateId,
  type Role,
} from "models/role";
import validateFeatures from "models/user/validate-features";
import type { User } from "models/user/types";

interface UpdateUserRoleInput {
  role_id?: string;
  excluded_features?: string[];
  additional_features?: string[];
}

async function findOneByUsername(username: string) {
  validateUsername(username);

  const userFound = await runSelectQuery();
  return userFound;

  async function runSelectQuery() {
    const results = await database.query<User>({
      text: `
        SELECT
          users.*, effective_user_features(users) AS features
        FROM
          users
        WHERE
          LOWER(username) = LOWER($1)
        ;`,
      values: [username],
    });

    if (results.rowCount === 0) {
      throw userNotFound();
    }

    return results.rows[0];
  }
}

async function update(
  username: string,
  input: UpdateUserRoleInput,
  context: AuditContext,
) {
  validateUsername(username);
  auditEvent.validateReason(context.reason);

  if (
    !input ||
    (input.role_id === undefined &&
      input.excluded_features === undefined &&
      input.additional_features === undefined)
  ) {
    throw new ValidationError({
      message: "Nenhuma alteração informada.",
      action: "Informe o papel ou as permissões individuais do usuário.",
    });
  }
  if (input.role_id !== undefined) {
    validateId(input.role_id);
  }

  const exclusions =
    input.excluded_features === undefined
      ? undefined
      : validateFeatures(input.excluded_features);
  const additions =
    input.additional_features === undefined
      ? undefined
      : validateFeatures(input.additional_features);
  const updatedUser = await runUpdateQuery();
  return updatedUser;

  async function runUpdateQuery() {
    const client = await database.getNewClient();
    try {
      await client.query("BEGIN");
      await lockAccessChanges(client);
      const actor = await findActor(client, context, "assign:roles");
      const managerCount = await countAccessManagers(client);
      const currentUserResults = await client.query<User>({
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
      const currentUser = currentUserResults.rows[0];

      if (!currentUser) {
        throw userNotFound();
      }

      if (
        currentUser.deactivated_at ||
        currentUser.features.includes("read:activation_token")
      ) {
        throw new ValidationError({
          message: "Esta conta ainda não está ativa.",
          action: "Ative a conta antes de atribuir um papel.",
        });
      }

      const roleId = input.role_id?.toLowerCase() ?? currentUser.role_id;
      if (!roleId) {
        throw new ValidationError({
          message: "O usuário ainda não possui um papel.",
          action: "Atribua um papel antes de definir exclusões individuais.",
        });
      }

      const roleResults = await client.query<Role>({
        text: `
          SELECT
            *
          FROM
            roles
          WHERE
            id = ANY($1::uuid[])
          ;`,
        values: [[roleId, currentUser.role_id].filter(Boolean)],
      });
      const roles = roleResults.rows;
      const assignedRole = roles.find((entry) => entry.id === roleId);
      if (!assignedRole) {
        throw new NotFoundError({
          message: "Papel não encontrado.",
          action: "Verifique se o identificador do papel está correto.",
        });
      }

      const previousFeatures = currentUser.role_id
        ? roles.find((entry) => entry.id === currentUser.role_id)!.features
        : currentUser.features.filter(
            (feature) =>
              featureCatalog[feature as FeatureCode]?.kind !== "system",
          );
      validateDelegation(actor, [
        ...previousFeatures,
        ...(currentUser.additional_features ?? []),
      ]);
      validateDelegation(actor, assignedRole.features);

      const additionalFeatures =
        additions ?? currentUser.additional_features ?? [];
      validateDelegation(actor, additionalFeatures);

      const excludedFeatures =
        exclusions ?? currentUser.excluded_features ?? [];
      // Restoring an exclusion also changes access, including when it is dormant in this role.
      const previousExclusions = currentUser.excluded_features ?? [];
      const addedExclusions = excludedFeatures.filter(
        (feature) => !previousExclusions.includes(feature),
      );
      const removedExclusions = previousExclusions.filter(
        (feature) => !excludedFeatures.includes(feature),
      );
      const changedExclusions = [...addedExclusions, ...removedExclusions];
      validateDelegation(actor, changedExclusions);

      await client.query({
        text: `
          UPDATE
            users
          SET
            role_id = $2,
            excluded_features = $3,
            additional_features = $4,
            features = ARRAY(
             SELECT feature FROM unnest(features) AS feature WHERE feature = 'banned'
            ),
            updated_at = clock_timestamp()
          WHERE
            id = $1
          ;`,
        values: [currentUser.id, roleId, excludedFeatures, additionalFeatures],
      });
      const updatedUserResults = await client.query<User>({
        text: `
          SELECT
            users.*, effective_user_features(users) AS features
          FROM
            users
          WHERE
            id = $1
          ;`,
        values: [currentUser.id],
      });
      const updatedUser = updatedUserResults.rows[0];
      await ensureAccessManagerRemains(client, managerCount);

      await auditEvent.record(
        client,
        {
          entity_type: "users",
          entity_id: currentUser.id,
          action: "update",
          before_data: currentUser,
          after_data: updatedUser,
        },
        context,
      );
      await client.query("COMMIT");
      return updatedUser;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      await client.end();
    }
  }
}

function validateUsername(username: string) {
  if (typeof username !== "string" || !/^[a-zA-Z0-9_]+$/.test(username)) {
    throw new ValidationError({
      message: "O username informado é inválido.",
      action: "Informe um username válido para realizar esta operação.",
    });
  }
}

function userNotFound() {
  return new NotFoundError({
    message: "O username informado não foi encontrado no sistema.",
    action: "Verifique se o username está digitado corretamente.",
  });
}

const userRole = { findOneByUsername, update };
export default userRole;
