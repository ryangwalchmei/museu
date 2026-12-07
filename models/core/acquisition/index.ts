import type { Client } from "pg";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import auditEvent, { type AuditContext } from "models/audit-event";

export const acquisitionMethods = [
  "donation",
  "purchase",
  "transfer",
  "exchange",
  "other",
] as const;
export const acquisitionStatuses = ["draft", "approved", "cancelled"] as const;

export interface CreateAcquisitionInput {
  method: (typeof acquisitionMethods)[number];
  source_agent_id?: string | null;
  acquisition_date?: string | null;
  date_description?: string | null;
  title_document_id?: string | null;
  total_amount?: string | null;
  currency?: string | null;
  restrictions?: string | null;
  notes?: string | null;
}
export type UpdateAcquisitionInput = Partial<CreateAcquisitionInput>;

export interface Acquisition extends Required<CreateAcquisitionInput> {
  id: string;
  acquisition_number: string;
  status: (typeof acquisitionStatuses)[number];
  approved_by: string | null;
  approved_at: Date | null;
  created_by: string;
  updated_by: string;
  created_at: Date;
  updated_at: Date;
  voided_at: Date | null;
  voided_by: string | null;
  void_reason: string | null;
  supersedes_id: string | null;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  cancellation_reason: string | null;
}

const editableFields = [
  "method",
  "source_agent_id",
  "acquisition_date",
  "date_description",
  "title_document_id",
  "total_amount",
  "currency",
  "restrictions",
  "notes",
] as const;

async function create(input: CreateAcquisitionInput, context: AuditContext) {
  validateActor(context);
  validateInput(input);
  validateAmountCurrency(input);
  return runTransaction(async (client) => {
    await validateLinks(client, input);
    const sequence = await client.query<{ number: string }>(
      "SELECT nextval('acquisitions_number_seq')::text AS number",
    );
    const number = `AQ-${sequence.rows[0].number.padStart(6, "0")}`;
    const result = await client.query<Acquisition>(
      `INSERT INTO acquisitions (acquisition_number, method, source_agent_id, acquisition_date,
        date_description, title_document_id, total_amount, currency, restrictions, notes, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11)
       RETURNING *, acquisition_date::text AS acquisition_date`,
      [
        number,
        ...editableFields.map((field) => input[field]?.trim() ?? null),
        context.actor_user_id,
      ],
    );
    await auditEvent.record(
      client,
      {
        entity_type: "acquisitions",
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
  validateId(id, "id");
  const result = await database.query<Acquisition>({
    text: "SELECT *, acquisition_date::text AS acquisition_date FROM acquisitions WHERE id = $1",
    values: [id],
  });
  if (!result.rows[0]) throw notFound();
  return result.rows[0];
}

async function listAll(
  options: {
    status?: string;
    method?: string;
    search?: string;
    limit?: string;
    offset?: string;
  } = {},
) {
  if (
    options.status !== undefined &&
    !acquisitionStatuses.includes(options.status as Acquisition["status"])
  )
    invalid("status", "Informe draft, approved ou cancelled.");
  if (
    options.method !== undefined &&
    !acquisitionMethods.includes(options.method as Acquisition["method"])
  )
    invalid("method", "Informe uma forma de aquisição válida.");
  if (
    options.search !== undefined &&
    (typeof options.search !== "string" || options.search.length > 100)
  )
    invalid("search", "Informe um texto de até 100 caracteres.");
  const limit = pageNumber(options.limit, 50, 1, 100, "limit");
  const offset = pageNumber(options.offset, 0, 0, 2147483647, "offset");
  const result = await database.query<Acquisition>({
    text: `SELECT *, acquisition_date::text AS acquisition_date FROM acquisitions
      WHERE ($1::text IS NULL OR status = $1) AND ($2::text IS NULL OR method = $2)
      AND ($3::text IS NULL OR strpos(lower(acquisition_number), lower($3)) > 0)
      ORDER BY created_at DESC, id DESC LIMIT $4 OFFSET $5`,
    values: [
      options.status ?? null,
      options.method ?? null,
      options.search?.trim() || null,
      limit,
      offset,
    ],
  });
  return result.rows;
}

async function update(
  id: string,
  input: UpdateAcquisitionInput,
  context: AuditContext,
) {
  validateId(id, "id");
  validateActor(context);
  validateInput(input, true);
  return runTransaction(async (client) => {
    const current = await lockDraft(client, id);
    const merged = {
      ...current,
      ...Object.fromEntries(
        Object.entries(input).filter(([, value]) => value !== undefined),
      ),
    };
    validateAmountCurrency(merged);
    await validateLinks(client, merged);
    const result = await client.query<Acquisition>(
      `UPDATE acquisitions SET method=$2, source_agent_id=$3, acquisition_date=$4, date_description=$5,
        title_document_id=$6, total_amount=$7, currency=$8, restrictions=$9, notes=$10,
        updated_by=$11, updated_at=now() WHERE id=$1 RETURNING *, acquisition_date::text AS acquisition_date`,
      [
        id,
        ...editableFields.map((field) => merged[field]?.trim() ?? null),
        context.actor_user_id,
      ],
    );
    await auditEvent.record(
      client,
      {
        entity_type: "acquisitions",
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

async function cancel(id: string, reason: unknown, context: AuditContext) {
  validateId(id, "id");
  validateActor(context);
  auditEvent.validateReason(reason);
  if ((reason as string).trim().length > 2000)
    invalid("reason", "Informe uma justificativa de até 2000 caracteres.");
  return runTransaction(async (client) => {
    const current = await lockDraft(client, id);
    const result = await client.query<Acquisition>(
      `UPDATE acquisitions SET status='cancelled', cancelled_at=now(), cancelled_by=$2,
        cancellation_reason=$3, updated_by=$2, updated_at=now()
        WHERE id=$1 RETURNING *, acquisition_date::text AS acquisition_date`,
      [id, context.actor_user_id, (reason as string).trim()],
    );
    await auditEvent.record(
      client,
      {
        entity_type: "acquisitions",
        entity_id: id,
        action: "cancel",
        before_data: current,
        after_data: result.rows[0],
      },
      { ...context, reason: reason as string },
    );
    return result.rows[0];
  });
}

async function lockDraft(client: Client, id: string) {
  const result = await client.query<Acquisition>(
    "SELECT *, acquisition_date::text AS acquisition_date FROM acquisitions WHERE id=$1 FOR UPDATE",
    [id],
  );
  const current = result.rows[0];
  if (!current) throw notFound();
  if (current.status !== "draft" || current.voided_at)
    throw new ValidationError({
      message: "Esta aquisição não está em rascunho.",
      action:
        "Somente aquisições em rascunho e não invalidadas podem ser alteradas ou canceladas.",
    });
  return current;
}

function validateActor(context: AuditContext) {
  validateId(context.actor_user_id, "actor_user_id");
  if (context.actor_type !== "user")
    invalid(
      "actor_user_id",
      "Use um usuário autenticado para registrar a operação.",
    );
}

function validateInput(input: UpdateAcquisitionInput, isUpdate = false) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    invalid("dados", "Informe um objeto com os dados da aquisição.");
  if (
    Object.keys(input).some(
      (field) =>
        !editableFields.includes(field as (typeof editableFields)[number]),
    )
  )
    invalid("dados", "Informe apenas campos editáveis da aquisição.");
  if (isUpdate && !editableFields.some((field) => input[field] !== undefined))
    throw new ValidationError({
      message: "Nenhum dado foi enviado para atualização.",
      action: "Informe ao menos um campo editável.",
    });
  if (
    (!isUpdate || input.method !== undefined) &&
    !acquisitionMethods.includes(input.method!)
  )
    invalid("method", "Informe uma forma de aquisição válida.");
  for (const field of ["source_agent_id", "title_document_id"] as const)
    if (input[field] !== undefined && input[field] !== null)
      validateId(input[field], field);
  for (const field of ["date_description", "restrictions", "notes"] as const) {
    const value = input[field];
    if (
      value !== undefined &&
      value !== null &&
      (typeof value !== "string" || value.trim().length > 10000)
    )
      invalid(field, "Informe um texto de até 10000 caracteres ou null.");
  }
  const date = input.acquisition_date;
  if (
    date !== undefined &&
    date !== null &&
    (typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      date.startsWith("0000") ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date)
  )
    invalid(
      "acquisition_date",
      "Informe uma data válida no formato AAAA-MM-DD.",
    );
  if (
    input.total_amount !== undefined &&
    input.total_amount !== null &&
    (typeof input.total_amount !== "string" ||
      !/^\d{1,16}(\.\d{1,2})?$/.test(input.total_amount))
  )
    invalid(
      "total_amount",
      "Informe um valor decimal não negativo como texto, com até 16 dígitos inteiros e 2 casas decimais.",
    );
  if (
    input.currency !== undefined &&
    input.currency !== null &&
    (typeof input.currency !== "string" || !/^[A-Z]{3}$/.test(input.currency))
  )
    invalid(
      "currency",
      "Informe uma moeda com três letras maiúsculas, como BRL.",
    );
}

function validateAmountCurrency(input: UpdateAcquisitionInput) {
  if (input.total_amount != null && !input.currency)
    invalid("currency", "Informe a moeda quando houver valor monetário.");
}

async function validateLinks(client: Client, input: UpdateAcquisitionInput) {
  if (input.source_agent_id) {
    const result = await client.query(
      "SELECT id FROM agents WHERE id=$1 AND deleted_at IS NULL AND is_active=true FOR SHARE",
      [input.source_agent_id],
    );
    if (!result.rows[0])
      invalid("source_agent_id", "Selecione um agente ativo e não excluído.");
  }
  if (input.title_document_id) {
    const result = await client.query(
      "SELECT id FROM documents WHERE id=$1 AND deleted_at IS NULL FOR SHARE",
      [input.title_document_id],
    );
    if (!result.rows[0])
      invalid(
        "title_document_id",
        "Selecione um documento existente e não excluído.",
      );
  }
}

function validateId(value: unknown, field: string): asserts value is string {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
    invalid(field, "Informe um UUID válido.");
}

function invalid(field: string, action: string): never {
  throw new ValidationError({
    message: `O campo ${field} é inválido.`,
    action,
  });
}

function notFound() {
  return new NotFoundError({
    message: "Aquisição não encontrada.",
    action: "Verifique se o identificador da aquisição está correto.",
  });
}

function pageNumber(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
  field: string,
) {
  if (value === undefined) return fallback;
  if (
    typeof value !== "string" ||
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(Number(value)) ||
    Number(value) < min ||
    Number(value) > max
  )
    invalid(field, `Informe um inteiro entre ${min} e ${max}.`);
  return Number(value);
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

const acquisition = { create, findOneById, listAll, update, cancel };
export default acquisition;
