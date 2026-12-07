import auditEvent, { type AuditContext } from "models/audit-event";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";

export type AccessLevel = "internal" | "restricted" | "public";

export interface Document {
  id: string;
  title: string;
  document_type: string;
  reference_number: string | null;
  document_date: Date | null;
  date_description: string | null;
  author_agent_id: string | null;
  storage_key: string | null;
  external_url: string | null;
  mime_type: string | null;
  size_bytes: string | null;
  checksum_sha256: string | null;
  physical_location_id: string | null;
  description: string | null;
  access_level: AccessLevel;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  deleted_by: string | null;
}

export interface CreateDocumentInput {
  title: string;
  document_type: string;
  reference_number?: string | null;
  document_date?: string | Date | null;
  date_description?: string | null;
  author_agent_id?: string | null;
  external_url?: string | null;
  physical_location_id?: string | null;
  description?: string | null;
  access_level?: AccessLevel;
  storage_key?: string | null;
  mime_type?: string | null;
  size_bytes?: number | null;
  checksum_sha256?: string | null;
}

export type DocumentMetadata = Omit<
  CreateDocumentInput,
  "storage_key" | "mime_type" | "size_bytes" | "checksum_sha256"
>;
export type UpdateDocumentInput = Partial<DocumentMetadata>;
export interface FindAllDocumentsOptions {
  search?: string;
  document_type?: string;
  access_level?: AccessLevel;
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
      action: "Informe um UUID válido.",
    });
  }
}

function validateAccessLevel(value: unknown) {
  if (!["internal", "restricted", "public"].includes(value as string)) {
    throw new ValidationError({
      message: "Nível de acesso inválido.",
      action: "Informe internal, restricted ou public.",
    });
  }
}

function validateText(
  value: unknown,
  field: string,
  maxLength: number,
  required = false,
) {
  if (value == null && !required) return;
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.trim().length > maxLength
  ) {
    throw new ValidationError({
      message: `O campo ${field} é inválido.`,
      action: `Informe um texto entre 1 e ${maxLength} caracteres.`,
    });
  }
}

async function validateDocument(input: UpdateDocumentInput, isUpdate = false) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError({ message: "Dados do documento são inválidos." });
  }
  if (isUpdate && Object.values(input).every((value) => value === undefined)) {
    throw new ValidationError({
      message: "Nenhum dado foi enviado para atualização.",
      action: "Preencha os campos requeridos e tente novamente.",
    });
  }
  if (!isUpdate || input.title !== undefined)
    validateText(input.title, "title", 255, true);
  if (!isUpdate || input.document_type !== undefined)
    validateText(input.document_type, "document_type", 255, true);
  validateText(input.reference_number, "reference_number", 100);
  validateText(input.date_description, "date_description", 2000);
  validateText(input.description, "description", 2000);
  if (input.access_level !== undefined) validateAccessLevel(input.access_level);
  if (
    input.document_date != null &&
    ((typeof input.document_date !== "string" &&
      !(input.document_date instanceof Date)) ||
      (typeof input.document_date === "string" &&
        !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2}))?$/.test(
          input.document_date,
        )) ||
      Number.isNaN(new Date(input.document_date).getTime()))
  ) {
    throw new ValidationError({
      message: "Data do documento inválida.",
      action: "Informe uma data ISO 8601 válida.",
    });
  }
  if (typeof input.document_date === "string") {
    const date = input.document_date.slice(0, 10);
    if (
      date.startsWith("0000") ||
      new Date(date).toISOString().slice(0, 10) !== date
    ) {
      throw new ValidationError({
        message: "Data do documento inválida.",
        action: "Informe uma data ISO 8601 válida.",
      });
    }
  }
  if (input.external_url != null) {
    validateText(input.external_url, "external_url", 2048);
    try {
      const value = input.external_url.trim();
      const url = new URL(value);
      if (
        !/^https?:\/\//i.test(value) ||
        !["http:", "https:"].includes(url.protocol) ||
        !url.hostname ||
        url.username ||
        url.password ||
        /\s/.test(value)
      )
        throw new Error();
    } catch {
      throw new ValidationError({
        message: "URL externa inválida.",
        action: "Informe uma URL HTTP ou HTTPS sem credenciais.",
      });
    }
  }
  if (input.author_agent_id != null) {
    validateId(input.author_agent_id, "author_agent_id");
    const result = await database.query({
      text: "SELECT id FROM agents WHERE id = $1 AND deleted_at IS NULL;",
      values: [input.author_agent_id],
    });
    if (!result.rows.length)
      throw new ValidationError({
        message: "O agente autor informado não existe.",
        action: "Informe um agente válido.",
      });
  }
  if (input.physical_location_id != null) {
    validateId(input.physical_location_id, "physical_location_id");
    const result = await database.query({
      text: "SELECT id FROM locations WHERE id = $1 AND deleted_at IS NULL AND is_active = true;",
      values: [input.physical_location_id],
    });
    if (!result.rows.length)
      throw new ValidationError({
        message: "A localização física informada não existe ou está inativa.",
        action: "Informe uma localização ativa.",
      });
  }
}

async function create(
  input: CreateDocumentInput,
  context: AuditContext = { actor_type: "system" },
) {
  await validateDocument(input);
  const hasFile = input.storage_key != null;
  if (hasFile) {
    validateText(input.storage_key, "storage_key", 1024, true);
    validateText(input.mime_type, "mime_type", 150, true);
    if (!Number.isSafeInteger(input.size_bytes) || input.size_bytes! <= 0) {
      throw new ValidationError({
        message: "Tamanho do arquivo inválido.",
        action: "Informe um tamanho maior que zero.",
      });
    }
    if (
      typeof input.checksum_sha256 !== "string" ||
      !/^[a-f0-9]{64}$/i.test(input.checksum_sha256)
    ) {
      throw new ValidationError({
        message: "Checksum SHA-256 inválido.",
        action: "Informe um hash SHA-256 de 64 caracteres.",
      });
    }
    if (input.external_url != null)
      throw new ValidationError({
        message:
          "Documento não pode possuir arquivo e URL externa ao mesmo tempo.",
      });
  } else if (
    [input.mime_type, input.size_bytes, input.checksum_sha256].some(
      (value) => value != null,
    )
  ) {
    throw new ValidationError({
      message: "Dados técnicos exigem um arquivo armazenado.",
    });
  }
  const result = await auditEvent.runMutation<Document>(
    "documents",
    "create",
    context,
    {
      text: `INSERT INTO documents (
      title, document_type, reference_number, document_date, date_description,
      author_agent_id, storage_key, external_url, mime_type, size_bytes,
      checksum_sha256, physical_location_id, description, access_level
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *;`,
      values: [
        input.title.trim(),
        input.document_type.trim(),
        input.reference_number?.trim() ?? null,
        input.document_date ?? null,
        input.date_description?.trim() ?? null,
        input.author_agent_id ?? null,
        input.storage_key ?? null,
        input.external_url?.trim() ?? null,
        input.mime_type ?? null,
        input.size_bytes ?? null,
        input.checksum_sha256?.toLowerCase() ?? null,
        input.physical_location_id ?? null,
        input.description?.trim() ?? null,
        input.access_level ?? "internal",
      ],
    },
  );
  return result.rows[0];
}

async function findOneById(id: string) {
  validateId(id);
  const result = await database.query<Document>({
    text: "SELECT * FROM documents WHERE id = $1 AND deleted_at IS NULL LIMIT 1;",
    values: [id],
  });
  if (!result.rows[0])
    throw new NotFoundError({
      message: "Documento não encontrado.",
      action: "Verifique se o identificador do documento está correto.",
    });
  return result.rows[0];
}

async function listAll(options: FindAllDocumentsOptions = {}) {
  if (options.search !== undefined && typeof options.search !== "string")
    throw new ValidationError({ message: "Filtro de pesquisa inválido." });
  if (options.document_type !== undefined)
    validateText(options.document_type, "document_type", 255, true);
  if (options.access_level !== undefined)
    validateAccessLevel(options.access_level);
  const result = await database.query<Document>({
    text: `SELECT * FROM documents WHERE deleted_at IS NULL
      AND ($1::text IS NULL OR strpos(lower(title), lower($1)) > 0 OR strpos(lower(reference_number), lower($1)) > 0)
      AND ($2::text IS NULL OR document_type = $2)
      AND ($3::text IS NULL OR access_level = $3)
      ORDER BY created_at DESC, updated_at DESC, id DESC;`,
    values: [
      options.search?.trim() || null,
      options.document_type?.trim() ?? null,
      options.access_level ?? null,
    ],
  });
  return result.rows;
}

async function update(
  id: string,
  input: UpdateDocumentInput,
  context: AuditContext = { actor_type: "system" },
) {
  const current = await findOneById(id);
  await validateDocument(input, true);
  if (current.storage_key && input.external_url != null)
    throw new ValidationError({
      message:
        "Documento não pode possuir arquivo e URL externa ao mesmo tempo.",
    });
  const result = await auditEvent.runMutation<Document>(
    "documents",
    "update",
    context,
    {
      text: `UPDATE documents SET
      title = CASE WHEN $2::boolean THEN $3 ELSE title END,
      document_type = CASE WHEN $4::boolean THEN $5 ELSE document_type END,
      reference_number = CASE WHEN $6::boolean THEN $7 ELSE reference_number END,
      document_date = CASE WHEN $8::boolean THEN $9::timestamptz ELSE document_date END,
      date_description = CASE WHEN $10::boolean THEN $11 ELSE date_description END,
      author_agent_id = CASE WHEN $12::boolean THEN $13::uuid ELSE author_agent_id END,
      external_url = CASE WHEN $14::boolean THEN $15 ELSE external_url END,
      physical_location_id = CASE WHEN $16::boolean THEN $17::uuid ELSE physical_location_id END,
      description = CASE WHEN $18::boolean THEN $19 ELSE description END,
      access_level = CASE WHEN $20::boolean THEN $21 ELSE access_level END,
      updated_at = now()
      WHERE id = $1 AND deleted_at IS NULL RETURNING *;`,
      values: [
        id,
        input.title !== undefined,
        input.title?.trim() ?? null,
        input.document_type !== undefined,
        input.document_type?.trim() ?? null,
        input.reference_number !== undefined,
        input.reference_number?.trim() ?? null,
        input.document_date !== undefined,
        input.document_date ?? null,
        input.date_description !== undefined,
        input.date_description?.trim() ?? null,
        input.author_agent_id !== undefined,
        input.author_agent_id ?? null,
        input.external_url !== undefined,
        input.external_url?.trim() ?? null,
        input.physical_location_id !== undefined,
        input.physical_location_id ?? null,
        input.description !== undefined,
        input.description?.trim() ?? null,
        input.access_level !== undefined,
        input.access_level ?? null,
      ],
    },
    id,
  );
  if (!result.rows[0])
    throw new NotFoundError({
      message: "Documento não encontrado.",
      action: "Verifique se o identificador do documento está correto.",
    });
  return result.rows[0];
}

async function softDelete(
  id: string,
  userId: string,
  context: AuditContext = { actor_type: "system" },
) {
  validateId(id);
  validateId(userId, "deleted_by");
  const client = await database.getNewClient();
  try {
    await client.query("BEGIN");
    const current = (
      await client.query<Document>(
        "SELECT * FROM documents WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [id],
      )
    ).rows[0];
    if (!current)
      throw new NotFoundError({
        message: "Documento não encontrado.",
        action: "Verifique se o identificador do documento está correto.",
      });
    const movementEvidence = await client.query(
      "SELECT 1 FROM item_movements WHERE document_id=$1 LIMIT 1",
      [id],
    );
    if (movementEvidence.rows.length)
      throw new ValidationError({
        message: "Este documento comprova uma movimentação.",
        action: "Preserve o documento para consulta histórica.",
      });
    const acquisitionEvidence = await client.query(
      "SELECT 1 FROM acquisitions WHERE title_document_id=$1 AND approved_at IS NOT NULL LIMIT 1",
      [id],
    );
    if (acquisitionEvidence.rows.length)
      throw new ValidationError({
        message: "Este documento comprova uma aquisição aprovada.",
        action: "Preserve o documento para consulta histórica.",
      });
    const evidence = await client.query(
      `SELECT 1 FROM entry_items WHERE resolution_document_id = $1
       UNION ALL SELECT 1 FROM entry_records WHERE receipt_document_id = $1 AND received_at IS NOT NULL LIMIT 1`,
      [id],
    );
    if (evidence.rows.length)
      throw new ValidationError({
        message: "Este documento comprova um procedimento de entrada.",
        action: "Preserve o documento para consulta histórica.",
      });
    const result = await client.query<Document>(
      "UPDATE documents SET deleted_at = now(), deleted_by = $2, updated_at = now() WHERE id = $1 RETURNING *",
      [id, userId],
    );
    await auditEvent.record(
      client,
      {
        entity_type: "documents",
        entity_id: id,
        action: "soft_delete",
        before_data: current,
        after_data: result.rows[0],
      },
      context,
    );
    await client.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

const document = { create, findOneById, listAll, update, softDelete };
export default document;
