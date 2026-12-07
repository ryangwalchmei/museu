import type { Client } from "pg";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import auditEvent, { type AuditContext } from "models/audit-event";

export const entryReasons = [
  "donation_offer",
  "purchase_offer",
  "loan",
  "identification",
  "temporary_custody",
  "other",
] as const;
export const entryStatuses = ["draft", "open", "closed", "cancelled"] as const;

export interface CreateEntryRecordInput {
  title: string;
  entry_reason: (typeof entryReasons)[number];
  depositor_agent_id?: string | null;
  owner_agent_id?: string | null;
  expected_return_date?: string | null;
  terms?: string | null;
  receipt_document_id?: string | null;
  notes?: string | null;
}

export type UpdateEntryRecordInput = Partial<CreateEntryRecordInput>;

export interface EntryRecord extends Required<
  Omit<CreateEntryRecordInput, "title">
> {
  title: string | null;
  id: string;
  entry_number: string;
  created_at: Date;
  updated_at: Date;
  received_at: Date | null;
  received_by: string | null;
  status: (typeof entryStatuses)[number];
  closed_at: Date | null;
  voided_at: Date | null;
  voided_by: string | null;
  void_reason: string | null;
  supersedes_id: string | null;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  cancellation_reason: string | null;
}

const editableFields = [
  "title",
  "entry_reason",
  "depositor_agent_id",
  "owner_agent_id",
  "expected_return_date",
  "terms",
  "receipt_document_id",
  "notes",
] as const;

async function create(
  input: CreateEntryRecordInput,
  context: AuditContext = { actor_type: "system" },
) {
  validateInput(input);
  return runTransaction(async (client) => {
    await validateLinks(client, input);
    const sequence = await client.query<{ number: string }>(
      "SELECT nextval('entry_records_number_seq')::text AS number",
    );
    const number = `EN-${sequence.rows[0].number.padStart(6, "0")}`;
    const result = await client.query<EntryRecord>(
      `INSERT INTO entry_records (entry_number, entry_reason, depositor_agent_id, owner_agent_id,
        expected_return_date, terms, receipt_document_id, notes, title)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *, expected_return_date::text AS expected_return_date`,
      [
        number,
        input.entry_reason,
        input.depositor_agent_id ?? null,
        input.owner_agent_id ?? null,
        input.expected_return_date ?? null,
        input.terms?.trim() ?? null,
        input.receipt_document_id ?? null,
        input.notes?.trim() ?? null,
        input.title.trim(),
      ],
    );
    const created = result.rows[0];
    await auditEvent.record(
      client,
      {
        entity_type: "entry_records",
        entity_id: created.id,
        action: "create",
        after_data: created,
      },
      context,
    );
    return created;
  });
}

async function findOneById(id: string) {
  validateId(id, "id");
  const result = await database.query<EntryRecord>({
    text: "SELECT *, expected_return_date::text AS expected_return_date FROM entry_records WHERE id = $1",
    values: [id],
  });
  if (!result.rows[0]) throw notFound();
  return result.rows[0];
}

interface ListOptions {
  status?: string;
  entry_reason?: string;
  search?: string;
  limit?: string;
  offset?: string;
}

async function listAll(options: ListOptions = {}) {
  if (
    options.status !== undefined &&
    !entryStatuses.includes(options.status as EntryRecord["status"])
  )
    invalid("status", "Informe draft, open, closed ou cancelled.");
  if (
    options.entry_reason !== undefined &&
    !entryReasons.includes(options.entry_reason as EntryRecord["entry_reason"])
  )
    invalid("entry_reason", "Informe um motivo de entrada válido.");
  if (
    options.search !== undefined &&
    (typeof options.search !== "string" || options.search.length > 100)
  )
    invalid("search", "Informe um texto de até 100 caracteres.");
  const limit = pageNumber(options.limit, 50, 1, 100, "limit");
  const offset = pageNumber(options.offset, 0, 0, 2147483647, "offset");
  const result = await database.query<EntryRecord>({
    text: `SELECT *, expected_return_date::text AS expected_return_date FROM entry_records
      WHERE ($1::text IS NULL OR status = $1) AND ($2::text IS NULL OR entry_reason = $2)
      AND ($3::text IS NULL OR strpos(lower(entry_number), lower($3)) > 0 OR strpos(lower(title), lower($3)) > 0)
      ORDER BY created_at DESC, id DESC LIMIT $4 OFFSET $5`,
    values: [
      options.status ?? null,
      options.entry_reason ?? null,
      options.search?.trim() || null,
      limit,
      offset,
    ],
  });
  return result.rows;
}

async function update(
  id: string,
  input: UpdateEntryRecordInput,
  context: AuditContext = { actor_type: "system" },
) {
  validateId(id, "id");
  validateInput(input, true);
  return runTransaction(async (client) => {
    const found = await client.query<EntryRecord>(
      "SELECT *, expected_return_date::text AS expected_return_date FROM entry_records WHERE id = $1 FOR UPDATE",
      [id],
    );
    const current = found.rows[0];
    if (!current) throw notFound();
    const fillingLegacyTitle =
      current.title === null &&
      Object.keys(input).every((field) => field === "title");
    if (
      current.voided_at ||
      (current.status !== "draft" && !fillingLegacyTitle)
    ) {
      throw new ValidationError({
        message: "Esta entrada não está em rascunho.",
        action:
          "Entradas recebidas ou canceladas não podem ser alteradas ou canceladas por este fluxo.",
      });
    }
    const merged = {
      ...current,
      ...Object.fromEntries(
        Object.entries(input).filter(([, value]) => value !== undefined),
      ),
    };
    if (!fillingLegacyTitle) await validateLinks(client, merged);
    const result = await client.query<EntryRecord>(
      `UPDATE entry_records SET entry_reason = $2, depositor_agent_id = $3, owner_agent_id = $4,
        expected_return_date = $5, terms = $6, receipt_document_id = $7, notes = $8, title = $9, updated_at = now()
        WHERE id = $1 RETURNING *, expected_return_date::text AS expected_return_date`,
      [
        id,
        merged.entry_reason,
        merged.depositor_agent_id,
        merged.owner_agent_id,
        merged.expected_return_date,
        merged.terms?.trim() ?? null,
        merged.receipt_document_id,
        merged.notes?.trim() ?? null,
        merged.title?.trim() ?? null,
      ],
    );
    await auditEvent.record(
      client,
      {
        entity_type: "entry_records",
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

async function attachReceipt(
  id: string,
  documentId: unknown,
  context: AuditContext = { actor_type: "system" },
) {
  validateId(id, "id");
  validateId(documentId, "receipt_document_id");
  return runTransaction(async (client) => {
    const found = await client.query<EntryRecord>(
      "SELECT *, expected_return_date::text AS expected_return_date FROM entry_records WHERE id = $1 FOR UPDATE",
      [id],
    );
    const current = found.rows[0];
    if (!current) throw notFound();
    if (!["draft", "open"].includes(current.status) || current.voided_at) {
      throw new ValidationError({
        message: "Esta entrada não pode receber um comprovante.",
        action:
          "Selecione uma entrada em rascunho ou aberta, que não esteja invalidada.",
      });
    }
    if (current.receipt_document_id) {
      throw new ValidationError({
        message: "Esta entrada já possui um comprovante.",
        action: "Atualize a consulta para visualizar o documento vinculado.",
      });
    }
    await validateLinks(client, { receipt_document_id: documentId });
    const result = await client.query<EntryRecord>(
      "UPDATE entry_records SET receipt_document_id = $2, updated_at = now() WHERE id = $1 RETURNING *, expected_return_date::text AS expected_return_date",
      [id, documentId],
    );
    await auditEvent.record(
      client,
      {
        entity_type: "entry_records",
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

async function receive(id: string, receivedAt: unknown, context: AuditContext) {
  validateId(id, "id");
  validateId(context.actor_user_id, "received_by");
  if (context.actor_type !== "user")
    invalid(
      "received_by",
      "Confirme o recebimento com um usuário autenticado.",
    );
  if (
    typeof receivedAt !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(
      receivedAt,
    ) ||
    !Number.isFinite(Date.parse(receivedAt))
  )
    invalid("received_at", "Informe data e hora válidas com fuso horário.");
  const calendarDate = receivedAt.slice(0, 10);
  if (
    calendarDate.startsWith("0000") ||
    new Date(calendarDate).toISOString().slice(0, 10) !== calendarDate
  )
    invalid("received_at", "Informe data e hora válidas com fuso horário.");
  const receivedDate = new Date(receivedAt);
  if (receivedDate.getTime() > Date.now())
    invalid("received_at", "O recebimento não pode estar no futuro.");
  return runTransaction(async (client) => {
    const current = await lockDraft(client, id);
    await validateLinks(client, current);
    const localDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Fortaleza",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(receivedDate);
    if (
      current.expected_return_date &&
      current.expected_return_date < localDate
    )
      invalid(
        "expected_return_date",
        "A devolução prevista não pode ser anterior ao recebimento.",
      );
    const result = await client.query<EntryRecord>(
      "UPDATE entry_records SET status = 'open', received_at = $2, received_by = $3, updated_at = now() WHERE id = $1 RETURNING *, expected_return_date::text AS expected_return_date",
      [id, receivedDate, context.actor_user_id],
    );
    await auditEvent.record(
      client,
      {
        entity_type: "entry_records",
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
  validateId(context.actor_user_id, "cancelled_by");
  if (context.actor_type !== "user")
    invalid("cancelled_by", "Cancele a entrada com um usuário autenticado.");
  auditEvent.validateReason(reason);
  if ((reason as string).trim().length > 2000)
    invalid("reason", "Informe uma justificativa de até 2000 caracteres.");
  return runTransaction(async (client) => {
    const current = await lockDraft(client, id);
    const result = await client.query<EntryRecord>(
      `UPDATE entry_records SET status = 'cancelled', cancelled_at = now(), cancelled_by = $2,
        cancellation_reason = $3, updated_at = now() WHERE id = $1 RETURNING *, expected_return_date::text AS expected_return_date`,
      [id, context.actor_user_id, (reason as string).trim()],
    );
    await auditEvent.record(
      client,
      {
        entity_type: "entry_records",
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

async function close(id: string, context: AuditContext) {
  validateId(id, "id");
  validateId(context.actor_user_id, "actor_user_id");
  if (context.actor_type !== "user")
    invalid(
      "actor_user_id",
      "Use um usuário autenticado para encerrar a entrada.",
    );
  return runTransaction(async (client) => {
    const current = (
      await client.query<EntryRecord>(
        "SELECT *, expected_return_date::text AS expected_return_date FROM entry_records WHERE id = $1 FOR UPDATE",
        [id],
      )
    ).rows[0];
    if (!current) throw notFound();
    if (current.status !== "open" || current.voided_at)
      invalid(
        "status",
        "Somente entradas abertas e não invalidadas podem ser encerradas.",
      );
    const links = await client.query<{ outcome: string }>(
      "SELECT outcome FROM entry_items WHERE entry_id = $1 AND voided_at IS NULL",
      [id],
    );
    if (
      !links.rows.length ||
      links.rows.some((link) => link.outcome === "pending")
    )
      invalid(
        "entry_items",
        "Vincule os itens e resolva todos os vínculos válidos antes de encerrar a entrada.",
      );
    const result = await client.query<EntryRecord>(
      "UPDATE entry_records SET status = 'closed', closed_at = now(), updated_at = now() WHERE id = $1 RETURNING *, expected_return_date::text AS expected_return_date",
      [id],
    );
    await auditEvent.record(
      client,
      {
        entity_type: "entry_records",
        entity_id: id,
        action: "close",
        before_data: current,
        after_data: result.rows[0],
      },
      context,
    );
    return result.rows[0];
  });
}

async function lockDraft(client: Client, id: string) {
  const result = await client.query<EntryRecord>(
    "SELECT *, expected_return_date::text AS expected_return_date FROM entry_records WHERE id = $1 FOR UPDATE",
    [id],
  );
  const current = result.rows[0];
  if (!current) throw notFound();
  if (current.status !== "draft" || current.voided_at !== null) {
    throw new ValidationError({
      message: "Esta entrada não está em rascunho.",
      action:
        "Entradas recebidas ou canceladas não podem ser alteradas ou canceladas por este fluxo.",
    });
  }
  return current;
}

function validateInput(input: UpdateEntryRecordInput, isUpdate = false) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    invalid("dados", "Informe um objeto com os dados da entrada.");
  if (
    Object.keys(input).some(
      (field) =>
        !editableFields.includes(field as (typeof editableFields)[number]),
    )
  )
    invalid("dados", "Informe apenas campos editáveis da entrada.");
  if (isUpdate && !editableFields.some((field) => input[field] !== undefined)) {
    throw new ValidationError({
      message: "Nenhum dado foi enviado para atualização.",
      action: "Informe ao menos um campo editável.",
    });
  }
  if (
    (!isUpdate || input.entry_reason !== undefined) &&
    !entryReasons.includes(input.entry_reason!)
  )
    invalid("entry_reason", "Informe um motivo de entrada válido.");
  if (
    (!isUpdate || input.title !== undefined) &&
    (typeof input.title !== "string" ||
      !input.title.trim() ||
      input.title.trim().length > 200)
  )
    invalid("title", "Informe um título de até 200 caracteres.");
  for (const field of [
    "depositor_agent_id",
    "owner_agent_id",
    "receipt_document_id",
  ] as const) {
    if (input[field] !== undefined && input[field] !== null)
      validateId(input[field], field);
  }
  for (const field of ["terms", "notes"] as const) {
    const value = input[field];
    if (
      value !== undefined &&
      value !== null &&
      (typeof value !== "string" || value.trim().length > 10000)
    )
      invalid(field, "Informe um texto de até 10000 caracteres ou null.");
  }
  const date = input.expected_return_date;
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
      "expected_return_date",
      "Informe uma data válida no formato AAAA-MM-DD.",
    );
}

async function validateLinks(
  client: Client,
  input: Pick<
    UpdateEntryRecordInput,
    "depositor_agent_id" | "owner_agent_id" | "receipt_document_id"
  >,
) {
  for (const field of ["depositor_agent_id", "owner_agent_id"] as const) {
    if (!input[field]) continue;
    const result = await client.query(
      "SELECT id FROM agents WHERE id = $1 AND deleted_at IS NULL AND is_active = true FOR SHARE",
      [input[field]],
    );
    if (!result.rows[0])
      invalid(field, "Selecione um agente ativo e não excluído.");
  }
  if (input.receipt_document_id) {
    const result = await client.query(
      "SELECT id FROM documents WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
      [input.receipt_document_id],
    );
    if (!result.rows[0])
      invalid(
        "receipt_document_id",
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
    message: "Entrada não encontrada.",
    action: "Verifique se o identificador da entrada está correto.",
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

const entryRecord = {
  create,
  findOneById,
  listAll,
  update,
  receive,
  cancel,
  attachReceipt,
  close,
};
export default entryRecord;
