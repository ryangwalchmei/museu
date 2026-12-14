import { createHash, randomBytes } from "node:crypto";
import type { Client } from "pg";
import database from "infra/database";
import email from "infra/email";
import webserver from "infra/webserver";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceError,
  ValidationError,
} from "infra/errors";
import auditEvent, { type AuditContext } from "models/audit-event";
import { lockAccessChanges } from "models/authorization/access-control";
import {
  findActor,
  validateDelegation,
  validateId,
  type Role,
} from "models/role";
import user from "models/user";
import validateFeatures from "models/user/validate-features";
import type { CreateUserInput } from "models/user/types";

export interface UserInvitation {
  id: string;
  email: string;
  role_id: string;
  invited_features: string[];
  additional_features: string[];
  excluded_features: string[];
  invited_by: string;
  token_hash: string;
  expires_at: Date;
  last_sent_at: Date;
  send_count: number;
  attempts: number;
  accepted_at: Date | null;
  accepted_user_id: string | null;
  revoked_at: Date | null;
  revoked_by: string | null;
  created_at: Date;
}

const EXPIRATION_IN_MILLISECONDS = 48 * 60 * 60 * 1000;

async function listAll(
  context: AuditContext,
  options: { limit?: unknown; offset?: unknown } = {},
) {
  const limit = options.limit === undefined ? 50 : Number(options.limit);
  const offset = options.offset === undefined ? 0 : Number(options.offset);
  if (
    (options.limit !== undefined && typeof options.limit !== "string") ||
    (options.offset !== undefined && typeof options.offset !== "string") ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isSafeInteger(offset) ||
    offset < 0
  ) {
    throw new ValidationError({
      message: "Paginação inválida.",
      action: "Informe limit entre 1 e 100 e offset a partir de zero.",
    });
  }
  return runTransaction(async (client) => {
    await findManager(client, context);
    const results = await client.query<UserInvitation>({
      text: `
        SELECT
          *
        FROM
          user_invitations
        ORDER BY
          created_at DESC, id DESC
        LIMIT
          $1
        OFFSET
          $2
        ;`,
      values: [limit, offset],
    });
    return results.rows;
  });
}

async function create(
  input: {
    email?: string;
    role_id?: string;
    additional_features?: string[];
    excluded_features?: string[];
  },
  context: AuditContext,
) {
  if (
    typeof input?.email !== "string" ||
    input.email.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())
  ) {
    throw new ValidationError({
      message: "O e-mail informado é inválido.",
      action: "Informe um e-mail válido para enviar o convite.",
    });
  }
  validateId(input.role_id!);
  const additionalFeatures = validateFeatures(
    input.additional_features === undefined ? [] : input.additional_features,
  );
  const excludedFeatures = validateFeatures(
    input.excluded_features === undefined ? [] : input.excluded_features,
  );
  const address = input.email.trim().toLowerCase();
  const token = randomBytes(32).toString("hex");
  const invitation = await runInsertQuery();
  await sendInvitation(invitation, token);
  return invitation;

  async function runInsertQuery() {
    return runTransaction(async (client) => {
      const actor = await findManager(client, context);
      const role = await findRole(client, input.role_id!);
      validateDelegation(actor, role.features);
      validateDelegation(actor, additionalFeatures);
      validateDelegation(actor, excludedFeatures);
      await validateEmailAvailable(client, address);
      await validateDeliveryLimit(client, actor.id);
      const pending = await client.query({
        text: `
        SELECT
          id
        FROM
          user_invitations
        WHERE
          lower(email) = $1
        AND
          accepted_at IS NULL
        AND
          revoked_at IS NULL
        ;`,
        values: [address],
      });
      if (pending.rowCount) {
        throw new ConflictError({
          message: "Já existe um convite pendente para este e-mail.",
          action: "Reenvie ou revogue o convite existente.",
        });
      }
      const results = await client.query<UserInvitation>({
        text: `
        INSERT INTO
          user_invitations (email, role_id, invited_features, invited_by, token_hash, expires_at, additional_features, excluded_features)
        VALUES
          ($1, $2, $3, $4, $5, clock_timestamp() + interval '48 hours', $6, $7)
        RETURNING
          *
        ;`,
        values: [
          address,
          role.id,
          role.features,
          actor.id,
          hashToken(token),
          additionalFeatures,
          excludedFeatures,
        ],
      });
      const created = results.rows[0];
      await auditEvent.record(
        client,
        {
          entity_type: "user_invitations",
          entity_id: created.id,
          action: "create",
          after_data: created,
        },
        context,
      );
      return created;
    });
  }
}

async function resend(id: string, context: AuditContext) {
  validateId(id);
  const token = randomBytes(32).toString("hex");
  const invitation = await runUpdateQuery();
  await sendInvitation(invitation, token);
  return invitation;

  async function runUpdateQuery() {
    return runTransaction(async (client) => {
      const actor = await findManager(client, context);
      const current = await findById(client, id);
      ensurePending(current);
      const role = await findRole(client, current.role_id);
      validateDelegation(actor, role.features);
      const inviter = await findManager(client, {
        actor_type: "user",
        actor_user_id: current.invited_by,
      });
      validateDelegation(inviter, role.features);
      validateDelegation(actor, [
        ...current.additional_features,
        ...current.excluded_features,
      ]);
      validateDelegation(inviter, [
        ...current.additional_features,
        ...current.excluded_features,
      ]);
      await validateEmailAvailable(client, current.email);
      await validateDeliveryLimit(client, actor.id);
      if (
        Date.now() - current.last_sent_at.getTime() < 60_000 ||
        current.send_count >= 20
      ) {
        throw new ValidationError({
          message: "Limite de envio de convites atingido.",
          action: "Aguarde antes de tentar novamente ou revogue o convite.",
        });
      }
      const results = await client.query<UserInvitation>({
        text: `
        UPDATE
          user_invitations
        SET
          token_hash = $2, invited_features = $3, expires_at = clock_timestamp() + interval '48 hours', last_sent_at = clock_timestamp(), send_count = send_count + 1, attempts = 0
        WHERE
          id = $1
        RETURNING
          *
        ;`,
        values: [id, hashToken(token), role.features],
      });
      const updated = results.rows[0];
      await auditEvent.record(
        client,
        {
          entity_type: "user_invitations",
          entity_id: id,
          action: "update",
          before_data: current,
          after_data: updated,
        },
        context,
      );
      return updated;
    });
  }
}

async function revoke(id: string, context: AuditContext) {
  validateId(id);
  auditEvent.validateReason(context.reason);
  return runUpdateQuery();

  async function runUpdateQuery() {
    return runTransaction(async (client) => {
      const actor = await findManager(client, context);
      const current = await findById(client, id);
      ensurePending(current);
      validateDelegation(actor, [
        ...current.invited_features,
        ...current.additional_features,
        ...current.excluded_features,
      ]);
      const role = await findRole(client, current.role_id);
      validateDelegation(actor, role.features);
      const results = await client.query<UserInvitation>({
        text: `
        UPDATE
          user_invitations
        SET
          revoked_at = clock_timestamp(), revoked_by = $2
        WHERE
          id = $1
        RETURNING
          *
        ;`,
        values: [id, actor.id],
      });
      const updated = results.rows[0];
      await auditEvent.record(
        client,
        {
          entity_type: "user_invitations",
          entity_id: id,
          action: "cancel",
          before_data: current,
          after_data: updated,
        },
        context,
      );
      return updated;
    });
  }
}

async function validate(token: string) {
  validateToken(token);
  return runTransaction(async (client) => {
    const invitation = await findValidToken(client, token);
    await validateInvitationAccess(client, invitation);
    return { email: invitation.email, expires_at: invitation.expires_at };
  });
}

async function accept(
  input: Omit<CreateUserInput, "email"> & { token: string },
) {
  validateToken(input?.token);
  // Failed submissions with a valid token are bounded even when the transaction rolls back.
  const attempts = await database.query({
    text: `
        UPDATE
          user_invitations
        SET
          attempts = attempts + 1
        WHERE
          token_hash = $1
        AND
          accepted_at IS NULL
        AND
          revoked_at IS NULL
        AND
          expires_at > clock_timestamp()
        AND
          attempts < 10
        RETURNING
          id
        ;`,
    values: [hashToken(input.token)],
  });
  if (!attempts.rowCount) throw invalidInvitation();
  validateRegistration(input);
  return runInsertQuery();

  async function runInsertQuery() {
    return runTransaction(async (client) => {
      const invitation = await findValidToken(client, input.token, true);
      await validateInvitationAccess(client, invitation);
      await validateEmailAvailable(client, invitation.email);
      const createdUser = await user.create(
        {
          username: input.username.trim(),
          email: invitation.email,
          password: input.password,
          cpf: input.cpf,
          address: input.address.trim(),
          phone: input.phone?.trim() || null,
        },
        client,
      );
      await client.query({
        text: `
        UPDATE
          users
        SET
          role_id = $2, features = ARRAY[]::varchar[], additional_features = $3, excluded_features = $4
        WHERE
          id = $1
        ;`,
        values: [
          createdUser.id,
          invitation.role_id,
          invitation.additional_features,
          invitation.excluded_features,
        ],
      });
      const results = await client.query<UserInvitation>({
        text: `
        UPDATE
          user_invitations
        SET
          accepted_at = clock_timestamp(), accepted_user_id = $2
        WHERE
          id = $1
        RETURNING
          *
        ;`,
        values: [invitation.id, createdUser.id],
      });
      const context: AuditContext = {
        actor_type: "user",
        actor_user_id: createdUser.id,
      };
      await auditEvent.record(
        client,
        {
          entity_type: "user_invitations",
          entity_id: invitation.id,
          action: "update",
          before_data: invitation,
          after_data: results.rows[0],
        },
        context,
      );
      await auditEvent.record(
        client,
        {
          entity_type: "users",
          entity_id: createdUser.id,
          action: "create",
          after_data: {
            ...createdUser,
            role_id: invitation.role_id,
            features: [
              ...new Set([
                ...invitation.invited_features,
                ...invitation.additional_features,
              ]),
            ].filter(
              (feature) => !invitation.excluded_features.includes(feature),
            ),
            additional_features: invitation.additional_features,
            excluded_features: invitation.excluded_features,
          },
        },
        context,
      );
      return { id: createdUser.id, username: createdUser.username };
    });
  }
}

async function findManager(client: Client, context: AuditContext) {
  await findActor(client, context, "create:user");
  return findActor(client, context, "assign:roles");
}

async function findRole(client: Client, id: string) {
  const results = await client.query<Role>({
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
  if (!results.rows[0])
    throw new NotFoundError({
      message: "Papel não encontrado.",
      action: "Verifique se o identificador do papel está correto.",
    });
  return results.rows[0];
}

async function findById(client: Client, id: string) {
  const results = await client.query<UserInvitation>({
    text: `
        SELECT
          *
        FROM
          user_invitations
        WHERE
          id = $1
        FOR UPDATE
        ;`,
    values: [id],
  });
  if (!results.rows[0]) throw invalidInvitation();
  return results.rows[0];
}

async function findValidToken(
  client: Client,
  token: string,
  accepting = false,
) {
  const results = await client.query<UserInvitation>({
    text: `
        SELECT
          *
        FROM
          user_invitations
        WHERE
          token_hash = $1
        AND
          accepted_at IS NULL
        AND
          revoked_at IS NULL
        AND
          expires_at > clock_timestamp()
        AND
          attempts <= $2
        FOR UPDATE
        ;`,
    values: [hashToken(token), accepting ? 10 : 9],
  });
  if (!results.rows[0]) throw invalidInvitation();
  return results.rows[0];
}

async function validateInvitationAccess(
  client: Client,
  invitation: UserInvitation,
) {
  try {
    const actor = await findManager(client, {
      actor_type: "user",
      actor_user_id: invitation.invited_by,
    });
    const role = await findRole(client, invitation.role_id);
    validateDelegation(actor, role.features);
    validateDelegation(actor, [
      ...invitation.additional_features,
      ...invitation.excluded_features,
    ]);
    if (
      [...role.features].sort().join(",") !==
      [...invitation.invited_features].sort().join(",")
    )
      throw invalidInvitation();
  } catch (error) {
    if (
      error instanceof ForbiddenError ||
      error instanceof NotFoundError ||
      error instanceof ValidationError
    )
      throw invalidInvitation();
    throw error;
  }
}

async function validateEmailAvailable(client: Client, address: string) {
  const results = await client.query({
    text: `
        SELECT
          id
        FROM
          users
        WHERE
          lower(email) = lower($1)
        ;`,
    values: [address],
  });
  if (results.rowCount)
    throw new ConflictError({
      message: "Já existe um usuário com este e-mail.",
      action: "Gerencie a conta existente em vez de enviar um convite.",
    });
}

async function validateDeliveryLimit(client: Client, actorId: string) {
  const results = await client.query<{ count: string }>({
    text: `
        SELECT
          count(*)
        FROM
          audit_events
        WHERE
          entity_type = 'user_invitations'
        AND
          actor_user_id = $1
        AND
          action IN ('create', 'update')
        AND
          occurred_at > now() - interval '1 hour'
        ;`,
    values: [actorId],
  });
  if (Number(results.rows[0].count) >= 20)
    throw new ValidationError({
      message: "Limite de envio de convites atingido.",
      action: "Aguarde uma hora antes de enviar novos convites.",
    });
}

async function sendInvitation(invitation: UserInvitation, token: string) {
  try {
    await email.send({
      from: "Museu Flora <contato@gwalchmei.com.br>",
      to: invitation.email,
      subject: "Convite para o Museu Flora",
      text: `
          Você foi convidado para o Museu Flora. Conclua seu cadastro em até 48 horas:\n\n${webserver.origin}/cadastro/convite#token=${token}\n\nSe você não esperava este convite, ignore este e-mail.
        ;`,
    });
  } catch {
    await runTransaction(async (client) => {
      const results = await client.query<UserInvitation>({
        text: `
        UPDATE
          user_invitations
        SET
          revoked_at = clock_timestamp()
        WHERE
          id = $1
        AND
          token_hash = $2
        AND
          accepted_at IS NULL
        AND
          revoked_at IS NULL
        RETURNING
          *
        ;`,
        values: [invitation.id, hashToken(token)],
      });
      if (results.rows[0])
        await auditEvent.record(
          client,
          {
            entity_type: "user_invitations",
            entity_id: invitation.id,
            action: "update",
            before_data: invitation,
            after_data: results.rows[0],
          },
          { actor_type: "system" },
        );
    });
    throw new ServiceError({
      message:
        "Não foi possível enviar o convite. Tente criar um novo convite.",
    });
  }
}

function validateToken(token: string) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token))
    throw invalidInvitation();
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function invalidInvitation() {
  return new NotFoundError({
    message: "Convite inválido ou indisponível.",
    action: "Solicite um novo convite ao administrador.",
  });
}

function ensurePending(invitation: UserInvitation) {
  if (invitation.accepted_at || invitation.revoked_at)
    throw invalidInvitation();
}

function validateRegistration(input: Omit<CreateUserInput, "email">) {
  if (
    typeof input.username !== "string" ||
    !/^[a-zA-Z0-9_]{1,30}$/.test(input.username.trim())
  )
    throw new ValidationError({
      message: "O username informado é inválido.",
      action: "Informe até 30 letras, números ou sublinhados.",
    });
  if (
    typeof input.password !== "string" ||
    !input.password.length ||
    Buffer.byteLength(input.password, "utf8") > 72
  )
    throw new ValidationError({
      message: "Senha inválida.",
      action: "Informe uma senha de até 72 bytes.",
    });
  if (
    typeof input.address !== "string" ||
    !input.address.trim() ||
    input.address.length > 2000
  )
    throw new ValidationError({
      message: "Endereço inválido.",
      action: "Informe um endereço de até 2000 caracteres.",
    });
  if (typeof input.cpf !== "string" || input.cpf.length > 30)
    throw new ValidationError({
      message: "CPF não foi informado ou inválido.",
      action: "Insira um CPF válido para realizar esta operação.",
    });
  if (
    input.phone != null &&
    (typeof input.phone !== "string" || input.phone.length > 30)
  )
    throw new ValidationError({
      message: "Telefone inválido.",
      action: "Informe um telefone de até 30 caracteres.",
    });
}

async function runTransaction<T>(operation: (client: Client) => Promise<T>) {
  const client = await database.getNewClient();
  try {
    await client.query("BEGIN");
    await lockAccessChanges(client);
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

const invitation = {
  create,
  listAll,
  resend,
  revoke,
  validate,
  accept,
  EXPIRATION_IN_MILLISECONDS,
};

export default invitation;
