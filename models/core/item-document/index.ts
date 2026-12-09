import auditEvent, { type AuditContext } from "models/audit-event";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import type { Client } from "pg";

export const relationshipTypes = [
  "provenance",
  "acquisition",
  "conservation",
  "reference",
  "other",
] as const;

export interface CreateItemDocumentInput {
  item_id: string;
  document_id: string;
  relationship_type: string;
  notes?: string | null;
}
export type UpdateItemDocumentInput = Partial<
  Pick<CreateItemDocumentInput, "relationship_type" | "notes">
>;
export interface ItemDocument extends Required<CreateItemDocumentInput> {
  id: string;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  deleted_by: string | null;
}

const visibleCondition = `EXISTS (SELECT 1 FROM collection_items ci WHERE ci.id = link.item_id AND ci.deleted_at IS NULL)
  AND EXISTS (SELECT 1 FROM documents d WHERE d.id = link.document_id AND d.deleted_at IS NULL)`;
const publicCondition = `EXISTS (SELECT 1 FROM collection_items ci WHERE ci.id = link.item_id AND ci.is_active AND ci.publication_status = 'published')
  AND EXISTS (SELECT 1 FROM documents d WHERE d.id = link.document_id AND d.access_level = 'public')`;

async function create(
  input: CreateItemDocumentInput,
  context: AuditContext = { actor_type: "system" },
) {
  validateInput(input);
  return runTransaction(async (client) => {
    await validateLinks(client, input);
    const result = await client.query<ItemDocument>(
      `INSERT INTO item_documents (item_id, document_id, relationship_type, notes)
       VALUES ($1,$2,$3,$4) RETURNING *`,
      [
        input.item_id,
        input.document_id,
        input.relationship_type,
        input.notes?.trim() || null,
      ],
    );
    await auditEvent.record(
      client,
      {
        entity_type: "item_documents",
        entity_id: result.rows[0].id,
        action: "create",
        after_data: result.rows[0],
      },
      context,
    );
    return result.rows[0];
  });
}

async function findOneById(id: string, publicOnly = false) {
  validateId(id);
  const result = await database.query<ItemDocument>({
    text: `SELECT link.* FROM item_documents link WHERE link.id=$1 AND link.deleted_at IS NULL
      AND (${visibleCondition}) AND (NOT $2::boolean OR (${publicCondition}))`,
    values: [id, publicOnly],
  });
  if (!result.rows[0]) throw notFound();
  return result.rows[0];
}

async function listAll(
  options: {
    item_id?: string;
    document_id?: string;
    relationship_type?: string;
    publicOnly?: boolean;
  } = {},
) {
  for (const field of ["item_id", "document_id"] as const)
    if (options[field] !== undefined) validateId(options[field], field);
  if (options.relationship_type !== undefined)
    validateRelationship(options.relationship_type);
  const result = await database.query<ItemDocument>({
    text: `SELECT link.* FROM item_documents link WHERE link.deleted_at IS NULL
      AND ($1::uuid IS NULL OR link.item_id=$1) AND ($2::uuid IS NULL OR link.document_id=$2)
      AND ($3::text IS NULL OR link.relationship_type=$3) AND (${visibleCondition})
      AND (NOT $4::boolean OR (${publicCondition})) ORDER BY link.created_at, link.id`,
    values: [
      options.item_id ?? null,
      options.document_id ?? null,
      options.relationship_type ?? null,
      options.publicOnly ?? false,
    ],
  });
  return result.rows;
}

async function update(
  id: string,
  input: UpdateItemDocumentInput,
  context: AuditContext = { actor_type: "system" },
) {
  validateId(id);
  validateInput(input, true);
  return runTransaction(async (client) => {
    const current = await lockLink(client, id);
    await validateLinks(client, current);
    if (
      input.relationship_type !== undefined &&
      input.relationship_type !== current.relationship_type
    )
      await protectEvidence(client, current);
    const result = await client.query<ItemDocument>(
      `UPDATE item_documents SET relationship_type=$2, notes=$3, updated_at=now() WHERE id=$1 RETURNING *`,
      [
        id,
        input.relationship_type ?? current.relationship_type,
        input.notes === undefined ? current.notes : input.notes?.trim() || null,
      ],
    );
    await auditEvent.record(
      client,
      {
        entity_type: "item_documents",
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
    const current = await lockLink(client, id);
    await protectEvidence(client, current);
    const result = await client.query<ItemDocument>(
      `UPDATE item_documents SET deleted_at=now(), deleted_by=$2, updated_at=now() WHERE id=$1 RETURNING *`,
      [id, userId],
    );
    await auditEvent.record(
      client,
      {
        entity_type: "item_documents",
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

async function lockLink(client: Client, id: string) {
  // Serialize changes to links for the same item before checking evidence.
  await client.query(
    "SELECT id FROM collection_items WHERE id=(SELECT item_id FROM item_documents WHERE id=$1) FOR UPDATE",
    [id],
  );
  const result = await client.query<ItemDocument>(
    "SELECT * FROM item_documents WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",
    [id],
  );
  if (!result.rows[0]) throw notFound();
  return result.rows[0];
}

async function protectEvidence(client: Client, link: ItemDocument) {
  const result = await client.query(
    `SELECT 1 FROM item_movements WHERE item_id=$1 AND document_id=$2
     UNION ALL SELECT 1 FROM acquisition_items ai JOIN acquisitions a ON a.id=ai.acquisition_id
       WHERE ai.item_id=$1 AND a.title_document_id=$2 AND a.approved_at IS NOT NULL
     UNION ALL SELECT 1 FROM entry_items ei JOIN entry_records er ON er.id=ei.entry_id
       WHERE ei.item_id=$1 AND (ei.resolution_document_id=$2 OR (er.receipt_document_id=$2 AND er.received_at IS NOT NULL))
     LIMIT 1`,
    [link.item_id, link.document_id],
  );
  if (result.rows.length)
    throw new ValidationError({
      message: "Este vínculo comprova um procedimento do item.",
      action: "Preserve o vínculo e o tipo de relação para consulta histórica.",
    });
}

async function validateLinks(
  client: Client,
  input: Pick<CreateItemDocumentInput, "item_id" | "document_id">,
) {
  const item = await client.query(
    "SELECT id FROM collection_items WHERE id=$1 AND deleted_at IS NULL FOR SHARE",
    [input.item_id],
  );
  if (!item.rows[0])
    throw new ValidationError({
      message: "Item do acervo inválido.",
      action: "Selecione um item existente e não excluído.",
    });
  const doc = await client.query(
    "SELECT id FROM documents WHERE id=$1 AND deleted_at IS NULL FOR SHARE",
    [input.document_id],
  );
  if (!doc.rows[0])
    throw new ValidationError({
      message: "Documento inválido.",
      action: "Selecione um documento existente e não excluído.",
    });
}

function notFound() {
  return new NotFoundError({
    message: "Vínculo de documento não encontrado.",
    action: "Verifique se o identificador está correto.",
  });
}

function validateRelationship(value: unknown) {
  if (
    typeof value !== "string" ||
    !relationshipTypes.some((type) => type === value)
  )
    throw new ValidationError({
      message: "O campo relationship_type é inválido.",
      action:
        "Informe provenance, acquisition, conservation, reference ou other.",
    });
}

function validateInput(
  input: Partial<CreateItemDocumentInput>,
  isUpdate = false,
) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ValidationError({
      message: "Dados do vínculo de documento são inválidos.",
      action: "Informe um objeto com os dados do vínculo.",
    });
  if (!isUpdate) {
    validateId(input.item_id, "item_id");
    validateId(input.document_id, "document_id");
  }
  if (!isUpdate || input.relationship_type !== undefined)
    validateRelationship(input.relationship_type);
  if (
    input.notes !== undefined &&
    input.notes !== null &&
    typeof input.notes !== "string"
  )
    throw new ValidationError({
      message: "O campo notes é inválido.",
      action: "Informe um texto ou null para notes.",
    });
  if (
    isUpdate &&
    input.notes === undefined &&
    input.relationship_type === undefined
  )
    throw new ValidationError({
      message: "Nenhum dado foi enviado para atualização.",
      action: "Preencha os campos requeridos e tente novamente.",
    });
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
      failure.constraint === "item_documents_unique"
    )
      throw new ValidationError({
        message:
          "Este documento já foi vinculado ao item com este tipo de relação.",
        action:
          "Consulte o vínculo existente, inclusive no histórico de exclusões.",
      });
    throw error;
  } finally {
    await client.end();
  }
}

const itemDocument = { create, listAll, findOneById, update, softDelete };

export default itemDocument;
