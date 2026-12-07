import auditEvent, { type AuditContext } from "models/audit-event";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import type { Client } from "pg";

export const roles = [
  "creator",
  "manufacturer",
  "designer",
  "former_owner",
  "user",
  "other",
] as const;
export const attributionStatuses = [
  "confirmed",
  "attributed",
  "uncertain",
] as const;

export interface CreateItemAgentRoleInput {
  item_id: string;
  agent_id: string;
  role: (typeof roles)[number];
  attribution_status: (typeof attributionStatuses)[number];
  start_year?: number | null;
  end_year?: number | null;
  date_description?: string | null;
  source_document_id?: string | null;
  notes?: string | null;
}

export type UpdateItemAgentRoleInput = Partial<CreateItemAgentRoleInput>;

export interface ItemAgentRole extends Required<CreateItemAgentRoleInput> {
  id: string;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  deleted_by: string | null;
}

export interface FindAllItemAgentRolesOptions {
  item_id?: string;
  agent_id?: string;
  role?: string;
}

async function create(
  input: CreateItemAgentRoleInput,
  context: AuditContext = { actor_type: "system" },
) {
  validateInput(input);

  return runTransaction(async (client) => {
    await validateLinks(client, input);

    const result = await client.query<ItemAgentRole>(
      `INSERT INTO item_agent_roles
        (item_id, agent_id, role, attribution_status, start_year, end_year, date_description, source_document_id, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        input.item_id,
        input.agent_id,
        input.role,
        input.attribution_status,
        input.start_year ?? null,
        input.end_year ?? null,
        input.date_description?.trim() ?? null,
        input.source_document_id ?? null,
        input.notes?.trim() ?? null,
      ],
    );

    await auditEvent.record(
      client,
      {
        entity_type: "item_agent_roles",
        entity_id: result.rows[0].id,
        action: "create",
        after_data: result.rows[0],
      },
      context,
    );

    return result.rows[0];
  });
}

async function findOneById(id: string) {
  validateId(id);

  const result = await database.query<ItemAgentRole>({
    text: `SELECT * FROM item_agent_roles
           WHERE id = $1 AND deleted_at IS NULL`,
    values: [id],
  });

  if (!result.rows[0])
    throw new NotFoundError({
      message: "Participação do agente não encontrada.",
      action: "Verifique se o identificador está correto.",
    });

  return result.rows[0];
}

async function listAll(options: FindAllItemAgentRolesOptions = {}) {
  for (const field of ["item_id", "agent_id"] as const) {
    if (options[field] !== undefined) validateId(options[field], field);
  }
  if (
    options.role !== undefined &&
    !roles.includes(options.role as CreateItemAgentRoleInput["role"])
  ) {
    throw new ValidationError({
      message: "O filtro role é inválido.",
      action: "Informe um papel válido para o filtro.",
    });
  }

  const result = await database.query<ItemAgentRole>({
    text: `SELECT * FROM item_agent_roles
           WHERE deleted_at IS NULL
             AND ($1::uuid IS NULL OR item_id = $1)
             AND ($2::uuid IS NULL OR agent_id = $2)
             AND ($3::text IS NULL OR role = $3)
           ORDER BY created_at DESC, id DESC`,
    values: [
      options.item_id ?? null,
      options.agent_id ?? null,
      options.role ?? null,
    ],
  });

  return result.rows;
}

async function update(
  id: string,
  input: UpdateItemAgentRoleInput,
  context: AuditContext = { actor_type: "system" },
) {
  validateId(id);
  validateInput(input, true);

  return runTransaction(async (client) => {
    const current = (
      await client.query<ItemAgentRole>(
        "SELECT * FROM item_agent_roles WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [id],
      )
    ).rows[0];

    if (!current)
      throw new NotFoundError({
        message: "Participação do agente não encontrada.",
        action: "Verifique se o identificador está correto.",
      });

    const next = {
      item_id: input.item_id === undefined ? current.item_id : input.item_id,
      agent_id:
        input.agent_id === undefined ? current.agent_id : input.agent_id,
      role: input.role === undefined ? current.role : input.role,
      attribution_status:
        input.attribution_status === undefined
          ? current.attribution_status
          : input.attribution_status,
      start_year:
        input.start_year === undefined ? current.start_year : input.start_year,
      end_year:
        input.end_year === undefined ? current.end_year : input.end_year,
      date_description:
        input.date_description === undefined
          ? current.date_description
          : (input.date_description?.trim() ?? null),
      source_document_id:
        input.source_document_id === undefined
          ? current.source_document_id
          : input.source_document_id,
      notes:
        input.notes === undefined
          ? current.notes
          : (input.notes?.trim() ?? null),
    };

    validateInput(next);
    await validateLinks(client, next);

    const result = await client.query<ItemAgentRole>(
      `UPDATE item_agent_roles SET
         item_id = $2, agent_id = $3, role = $4, attribution_status = $5, start_year = $6, end_year = $7, date_description = $8, source_document_id = $9, notes = $10, updated_at = now()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING *`,
      [
        id,
        next.item_id,
        next.agent_id,
        next.role,
        next.attribution_status,
        next.start_year,
        next.end_year,
        next.date_description,
        next.source_document_id,
        next.notes,
      ],
    );

    await auditEvent.record(
      client,
      {
        entity_type: "item_agent_roles",
        entity_id: id,
        action: "update",
        before_data: current,
        after_data: result.rows[0],
      },
      context,
    );

    return result.rows[0];
  });
}

async function softDelete(
  id: string,
  userId: string,
  reason: string,
  context?: AuditContext,
) {
  validateId(id);
  validateId(userId, "deleted_by");
  auditEvent.validateReason(reason);

  return runTransaction(async (client) => {
    const current = (
      await client.query<ItemAgentRole>(
        "SELECT * FROM item_agent_roles WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [id],
      )
    ).rows[0];

    if (!current)
      throw new NotFoundError({
        message: "Participação do agente não encontrada.",
        action: "Verifique se o identificador está correto.",
      });

    const result = await client.query<ItemAgentRole>(
      `UPDATE item_agent_roles
       SET deleted_at = now(), deleted_by = $2, updated_at = now()
       WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
      [id, userId],
    );

    await auditEvent.record(
      client,
      {
        entity_type: "item_agent_roles",
        entity_id: id,
        action: "soft_delete",
        before_data: current,
        after_data: result.rows[0],
      },
      { ...context, actor_type: "user", actor_user_id: userId, reason },
    );

    return result.rows[0];
  });
}

function validateInput(input: UpdateItemAgentRoleInput, isUpdate = false) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError({
      message: "Dados da participação são inválidos.",
      action: "Informe um objeto com os dados da participação.",
    });
  }

  if (
    isUpdate &&
    [
      input.item_id,
      input.agent_id,
      input.role,
      input.attribution_status,
      input.start_year,
      input.end_year,
      input.date_description,
      input.source_document_id,
      input.notes,
    ].every((value) => value === undefined)
  ) {
    throw new ValidationError({
      message: "Nenhum dado foi enviado para atualização.",
      action: "Preencha os campos requeridos e tente novamente.",
    });
  }

  for (const field of ["item_id", "agent_id"] as const) {
    if (!isUpdate || input[field] !== undefined)
      validateId(input[field], field);
  }

  if (
    input.source_document_id !== undefined &&
    input.source_document_id !== null
  )
    validateId(input.source_document_id, "source_document_id");

  for (const [field, values] of [
    ["role", roles],
    ["attribution_status", attributionStatuses],
  ] as const) {
    if (
      (!isUpdate || input[field] !== undefined) &&
      !(values as readonly unknown[]).includes(input[field])
    ) {
      throw new ValidationError({
        message: `O campo ${field} é inválido.`,
        action: `Informe um dos valores: ${values.join(", ")}.`,
      });
    }
  }

  for (const field of ["start_year", "end_year"] as const) {
    const value = input[field];
    if (
      value !== undefined &&
      value !== null &&
      (typeof value !== "number" ||
        !Number.isInteger(value) ||
        value < -2147483648 ||
        value > 2147483647)
    ) {
      throw new ValidationError({
        message: `O campo ${field} é inválido.`,
        action: "Informe um ano inteiro válido ou null.",
      });
    }
  }

  if (
    input.start_year != null &&
    input.end_year != null &&
    input.start_year > input.end_year
  ) {
    throw new ValidationError({
      message: "O intervalo de anos é inválido.",
      action: "Informe o ano final maior ou igual ao ano inicial.",
    });
  }

  for (const field of ["date_description", "notes"] as const) {
    if (
      input[field] !== undefined &&
      input[field] !== null &&
      typeof input[field] !== "string"
    ) {
      throw new ValidationError({
        message: `O campo ${field} é inválido.`,
        action: `Informe um texto ou null para ${field}.`,
      });
    }
  }
}

function validateId(value: unknown, field = "id") {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new ValidationError({
      message: `O campo ${field} é inválido.`,
      action: `Informe um UUID válido para ${field}.`,
    });
  }
}

async function validateLinks(client: Client, input: CreateItemAgentRoleInput) {
  // Lock references while saving the participation.
  const item = await client.query(
    "SELECT id FROM collection_items WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
    [input.item_id],
  );
  if (!item.rows[0])
    throw new ValidationError({
      message: "Item do acervo inválido.",
      action: "Selecione um item existente e não excluído.",
    });

  const agent = await client.query(
    "SELECT id FROM agents WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
    [input.agent_id],
  );
  if (!agent.rows[0])
    throw new ValidationError({
      message: "Agente inválido.",
      action: "Selecione um agente existente e não excluído.",
    });

  if (input.source_document_id) {
    const document = await client.query(
      "SELECT id FROM documents WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
      [input.source_document_id],
    );
    if (!document.rows[0])
      throw new ValidationError({
        message: "Documento de fonte inválido.",
        action: "Selecione um documento existente e não excluído.",
      });
  }
}

async function runTransaction<T>(operation: (client: Client) => Promise<T>) {
  const client = await database.getNewClient();

  try {
    await client.query("BEGIN");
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

const itemAgentRole = {
  create,
  findOneById,
  listAll,
  update,
  softDelete,
};

export default itemAgentRole;
