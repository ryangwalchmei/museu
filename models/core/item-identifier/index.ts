import auditEvent, { type AuditContext } from "models/audit-event";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import type { Client } from "pg";

export interface CreateItemIdentifierInput {
  item_id: string;
  identifier_type: string;
  value: string;
  issuer_agent_id?: string | null;
  notes?: string | null;
}

export type UpdateItemIdentifierInput = Partial<CreateItemIdentifierInput>;

export interface ItemIdentifier extends Required<CreateItemIdentifierInput> {
  id: string;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  deleted_by: string | null;
}

export interface FindAllItemIdentifiersOptions {
  item_id?: string;
  identifier_type?: string;
  search?: string;
}

async function create(
  input: CreateItemIdentifierInput,
  context: AuditContext = { actor_type: "system" },
) {
  validateInput(input);

  return runTransaction(async (client) => {
    await validateLinks(client, input);

    const result = await client.query<ItemIdentifier>(
      `INSERT INTO item_identifiers
        (item_id, identifier_type, value, issuer_agent_id, notes)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        input.item_id,
        input.identifier_type.trim(),
        input.value.trim(),
        input.issuer_agent_id ?? null,
        input.notes?.trim() ?? null,
      ],
    );

    await auditEvent.record(
      client,
      {
        entity_type: "item_identifiers",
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

  const result = await database.query<ItemIdentifier>({
    text: `SELECT * FROM item_identifiers
           WHERE id = $1 AND deleted_at IS NULL`,
    values: [id],
  });

  if (!result.rows[0])
    throw new NotFoundError({
      message: "Identificador do item não encontrado.",
      action: "Verifique se o identificador está correto.",
    });

  return result.rows[0];
}

async function listAll(options: FindAllItemIdentifiersOptions = {}) {
  if (options.item_id !== undefined) validateId(options.item_id, "item_id");

  for (const field of ["identifier_type", "search"] as const) {
    if (options[field] !== undefined && typeof options[field] !== "string") {
      throw new ValidationError({
        message: `O filtro ${field} é inválido.`,
        action: "Informe um texto válido para o filtro.",
      });
    }
  }

  const result = await database.query<ItemIdentifier>({
    text: `SELECT * FROM item_identifiers
           WHERE deleted_at IS NULL
             AND ($1::uuid IS NULL OR item_id = $1)
             AND ($2::text IS NULL OR lower(identifier_type) = lower($2))
             AND ($3::text IS NULL OR strpos(lower(value), lower($3)) > 0)
           ORDER BY created_at DESC, id DESC`,
    values: [
      options.item_id ?? null,
      options.identifier_type?.trim() || null,
      options.search?.trim() || null,
    ],
  });

  return result.rows;
}

async function update(
  id: string,
  input: UpdateItemIdentifierInput,
  context: AuditContext = { actor_type: "system" },
) {
  validateId(id);
  validateInput(input, true);

  return runTransaction(async (client) => {
    const current = (
      await client.query<ItemIdentifier>(
        "SELECT * FROM item_identifiers WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [id],
      )
    ).rows[0];

    if (!current)
      throw new NotFoundError({
        message: "Identificador do item não encontrado.",
        action: "Verifique se o identificador está correto.",
      });

    const next = {
      item_id: input.item_id ?? current.item_id,
      identifier_type: input.identifier_type?.trim() ?? current.identifier_type,
      value: input.value?.trim() ?? current.value,
      issuer_agent_id:
        input.issuer_agent_id === undefined
          ? current.issuer_agent_id
          : input.issuer_agent_id,
      notes:
        input.notes === undefined
          ? current.notes
          : (input.notes?.trim() ?? null),
    };

    await validateLinks(client, next);

    const result = await client.query<ItemIdentifier>(
      `UPDATE item_identifiers SET
         item_id = $2, identifier_type = $3, value = $4,
         issuer_agent_id = $5, notes = $6, updated_at = now()
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING *`,
      [
        id,
        next.item_id,
        next.identifier_type,
        next.value,
        next.issuer_agent_id,
        next.notes,
      ],
    );

    await auditEvent.record(
      client,
      {
        entity_type: "item_identifiers",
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
      await client.query<ItemIdentifier>(
        "SELECT * FROM item_identifiers WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [id],
      )
    ).rows[0];

    if (!current)
      throw new NotFoundError({
        message: "Identificador do item não encontrado.",
        action: "Verifique se o identificador está correto.",
      });

    const result = await client.query<ItemIdentifier>(
      `UPDATE item_identifiers
       SET deleted_at = now(), deleted_by = $2, updated_at = now()
       WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
      [id, userId],
    );

    await auditEvent.record(
      client,
      {
        entity_type: "item_identifiers",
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

function validateInput(input: UpdateItemIdentifierInput, isUpdate = false) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError({
      message: "Dados do identificador são inválidos.",
      action: "Informe um objeto com os dados do identificador.",
    });
  }

  if (
    isUpdate &&
    [
      input.item_id,
      input.identifier_type,
      input.value,
      input.issuer_agent_id,
      input.notes,
    ].every((value) => value === undefined)
  ) {
    throw new ValidationError({
      message: "Nenhum dado foi enviado para atualização.",
      action: "Preencha os campos requeridos e tente novamente.",
    });
  }

  if (!isUpdate || input.item_id !== undefined)
    validateId(input.item_id, "item_id");

  for (const field of ["identifier_type", "value"] as const) {
    if (!isUpdate || input[field] !== undefined) {
      if (typeof input[field] !== "string" || !input[field].trim()) {
        throw new ValidationError({
          message: `O campo ${field} é obrigatório.`,
          action: `Informe um texto não vazio para ${field}.`,
        });
      }
    }
  }

  if (input.issuer_agent_id !== undefined && input.issuer_agent_id !== null) {
    validateId(input.issuer_agent_id, "issuer_agent_id");
  }

  if (
    input.notes !== undefined &&
    input.notes !== null &&
    typeof input.notes !== "string"
  ) {
    throw new ValidationError({
      message: "O campo notes é inválido.",
      action: "Informe um texto ou null para notes.",
    });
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

async function validateLinks(client: Client, input: CreateItemIdentifierInput) {
  // Keep linked records from being deleted while the identifier is saved.
  const item = await client.query(
    "SELECT id FROM collection_items WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
    [input.item_id],
  );

  if (!item.rows[0]) {
    throw new ValidationError({
      message: "Item do acervo inválido.",
      action: "Selecione um item existente e não excluído.",
    });
  }

  if (input.issuer_agent_id) {
    const agent = await client.query(
      "SELECT id FROM agents WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
      [input.issuer_agent_id],
    );

    if (!agent.rows[0]) {
      throw new ValidationError({
        message: "Agente emissor inválido.",
        action: "Selecione um agente existente e não excluído.",
      });
    }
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

    const failure = error as { code?: string; constraint?: string };
    if (
      failure.code === "23505" &&
      failure.constraint === "item_identifiers_active_unique"
    ) {
      throw new ValidationError({
        message: "Este tipo e valor já estão cadastrados para o item.",
        action: "Informe outro tipo ou valor para o identificador.",
      });
    }

    throw error;
  } finally {
    await client.end();
  }
}

const itemIdentifier = {
  create,
  findOneById,
  listAll,
  update,
  softDelete,
};

export default itemIdentifier;
