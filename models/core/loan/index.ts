import type { LoanItem } from "models/core/loan-item";
import type { Client } from "pg";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import auditEvent, { type AuditContext } from "models/audit-event";

export const loanDirections = ["incoming", "outgoing"] as const;
export const loanStatuses = [
  "draft",
  "approved",
  "active",
  "closed",
  "cancelled",
] as const;

export interface CreateLoanInput {
  direction: (typeof loanDirections)[number];
  counterparty_agent_id: string;
  purpose: string;
  contact_agent_id?: string | null;
  starts_on?: string | null;
  due_on?: string | null;
  agreement_document_id?: string | null;
  insurance_document_id?: string | null;
  exhibition_id?: string | null;
  terms?: string | null;
  notes?: string | null;
}

export type UpdateLoanInput = Partial<CreateLoanInput>;

export interface Loan extends Required<CreateLoanInput> {
  id: string;
  loan_number: string;
  status: (typeof loanStatuses)[number];
  closed_at: Date | null;
  approved_at: Date | null;
  approved_by: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string;
  updated_by: string;
  voided_at: Date | null;
  voided_by: string | null;
  void_reason: string | null;
  supersedes_id: string | null;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  cancellation_reason: string | null;
}

const editableFields = [
  "direction",
  "counterparty_agent_id",
  "contact_agent_id",
  "purpose",
  "starts_on",
  "due_on",
  "agreement_document_id",
  "insurance_document_id",
  "exhibition_id",
  "terms",
  "notes",
] as const;
const returning = "*, starts_on::text AS starts_on, due_on::text AS due_on";

async function create(input: CreateLoanInput, context: AuditContext) {
  validateActor(context);
  validateInput(input);
  validateDates(input);
  return runTransaction(async (client) => {
    await validateLinks(client, input);
    const sequence = await client.query<{ number: string }>(
      "SELECT nextval('loans_number_seq')::text AS number",
    );
    const loanNumber = `EM-${sequence.rows[0].number.padStart(6, "0")}`;
    const result = await client.query<Loan>(
      `INSERT INTO loans (loan_number, direction, counterparty_agent_id, contact_agent_id, purpose, starts_on, due_on,
        agreement_document_id, insurance_document_id, exhibition_id, terms, notes, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13) RETURNING ${returning}`,
      [loanNumber, ...values(input), context.actor_user_id],
    );
    await record(client, "create", null, result.rows[0], context);
    return result.rows[0];
  });
}

async function findOneById(id: string) {
  validateId(id, "id");
  const result = await database.query<Loan>({
    text: `SELECT ${returning} FROM loans WHERE id=$1`,
    values: [id],
  });
  if (!result.rows[0]) throw notFound();
  return result.rows[0];
}

async function listAll(
  options: {
    status?: string;
    direction?: string;
    search?: string;
    limit?: string;
    offset?: string;
  } = {},
) {
  if (
    options.status !== undefined &&
    !loanStatuses.includes(options.status as Loan["status"])
  )
    invalid("status", "Informe draft, approved, active, closed ou cancelled.");
  if (
    options.direction !== undefined &&
    !loanDirections.includes(options.direction as Loan["direction"])
  )
    invalid("direction", "Informe incoming ou outgoing.");
  if (
    options.search !== undefined &&
    (typeof options.search !== "string" || options.search.length > 100)
  )
    invalid("search", "Informe um texto de até 100 caracteres.");
  const limit = pageNumber(options.limit, 50, 1, 100, "limit");
  const offset = pageNumber(options.offset, 0, 0, 2147483647, "offset");
  const result = await database.query<Loan>({
    text: `SELECT ${returning} FROM loans
      WHERE ($1::text IS NULL OR status=$1) AND ($2::text IS NULL OR direction=$2)
      AND ($3::text IS NULL OR strpos(lower(loan_number || ' ' || purpose), lower($3)) > 0)
      ORDER BY created_at DESC, id DESC LIMIT $4 OFFSET $5`,
    values: [
      options.status ?? null,
      options.direction ?? null,
      options.search?.trim() || null,
      limit,
      offset,
    ],
  });
  return result.rows;
}

async function update(
  id: string,
  input: UpdateLoanInput,
  context: AuditContext,
) {
  validateId(id, "id");
  validateActor(context);
  validateInput(input, true);
  return runTransaction(async (client) => {
    const current = await lockLoan(client, id);
    requireDraft(current);
    const merged = {
      ...current,
      ...Object.fromEntries(
        Object.entries(input).filter(([, value]) => value !== undefined),
      ),
    };
    validateDates(merged);
    await validateLinks(client, merged);
    const result = await client.query<Loan>(
      `UPDATE loans SET direction=$2, counterparty_agent_id=$3, contact_agent_id=$4, purpose=$5, starts_on=$6, due_on=$7,
       agreement_document_id=$8, insurance_document_id=$9, exhibition_id=$10, terms=$11, notes=$12,
       updated_by=$13, updated_at=now() WHERE id=$1 RETURNING ${returning}`,
      [id, ...values(merged), context.actor_user_id],
    );
    await record(client, "update", current, result.rows[0], context);
    return result.rows[0];
  });
}

async function cancel(id: string, reason: unknown, context: AuditContext) {
  validateId(id, "id");
  validateActor(context);
  auditEvent.validateReason(reason);
  return runTransaction(async (client) => {
    const current = await lockLoan(client, id);
    if (
      current.voided_at ||
      !["draft", "approved", "active"].includes(current.status)
    )
      invalid(
        "status",
        "Cancele apenas um empréstimo em rascunho, aprovado ou ativo, antes da primeira expedição.",
      );
    const items = (
      await client.query<LoanItem>(
        "SELECT * FROM loan_items WHERE loan_id=$1 ORDER BY id FOR UPDATE",
        [id],
      )
    ).rows;
    if (items.some((item) => item.dispatched_at !== null))
      invalid(
        "status",
        "Um empréstimo com expedição registrada não pode ser cancelado.",
      );
    for (const item of items.filter(
      (item) => !item.voided_at && item.status === "planned",
    )) {
      const cancelled = (
        await client.query<LoanItem>(
          `UPDATE loan_items SET status='cancelled', cancelled_at=now(), cancelled_by=$2, cancellation_reason=$3,
         updated_by=$2, updated_at=now() WHERE id=$1 RETURNING *`,
          [item.id, context.actor_user_id, (reason as string).trim()],
        )
      ).rows[0];
      await auditEvent.record(
        client,
        {
          entity_type: "loan_items",
          entity_id: item.id,
          action: "cancel",
          before_data: item,
          after_data: cancelled,
        },
        { ...context, reason: (reason as string).trim() },
      );
    }
    const result = await client.query<Loan>(
      `UPDATE loans SET status='cancelled', cancelled_at=now(), cancelled_by=$2, cancellation_reason=$3,
       updated_by=$2, updated_at=now() WHERE id=$1 RETURNING ${returning}`,
      [id, context.actor_user_id, (reason as string).trim()],
    );
    await record(client, "cancel", current, result.rows[0], {
      ...context,
      reason: (reason as string).trim(),
    });
    return result.rows[0];
  });
}

async function approve(id: string, context: AuditContext) {
  validateId(id, "id");
  validateActor(context);
  return runTransaction(async (client) => {
    const current = await lockLoan(client, id);
    requireDraft(current);
    await validateReady(client, current);
    const approved = (
      await client.query<Loan>(
        `UPDATE loans SET status='approved', approved_at=now(), approved_by=$2, updated_by=$2, updated_at=now()
       WHERE id=$1 RETURNING ${returning}`,
        [id, context.actor_user_id],
      )
    ).rows[0];
    await record(client, "approve", current, approved, context);
    return approved;
  });
}

async function activate(id: string, context: AuditContext) {
  validateId(id, "id");
  validateActor(context);
  return runTransaction(async (client) => {
    const current = await lockLoan(client, id);
    if (current.status !== "approved" || current.voided_at)
      invalid(
        "status",
        "Ative apenas um empréstimo aprovado e não invalidado.",
      );
    await validateReady(client, current);
    const active = (
      await client.query<Loan>(
        `UPDATE loans SET status='active', updated_by=$2, updated_at=now() WHERE id=$1 RETURNING ${returning}`,
        [id, context.actor_user_id],
      )
    ).rows[0];
    await record(client, "update", current, active, context);
    return active;
  });
}

async function close(id: string, context: AuditContext) {
  validateId(id, "id");
  validateActor(context);
  return runTransaction(async (client) => {
    const current = await lockLoan(client, id);
    if (current.status !== "active" || current.voided_at)
      invalid("status", "Encerre apenas um empréstimo ativo e não invalidado.");
    const items = (
      await client.query<LoanItem>(
        "SELECT * FROM loan_items WHERE loan_id=$1 AND voided_at IS NULL ORDER BY id FOR UPDATE",
        [id],
      )
    ).rows;
    if (
      !items.length ||
      items.some((item) => !["returned", "cancelled"].includes(item.status))
    )
      invalid(
        "status",
        "Resolva todos os itens antes de encerrar o empréstimo.",
      );
    const closed = (
      await client.query<Loan>(
        `UPDATE loans SET status='closed', closed_at=now(), updated_by=$2, updated_at=now() WHERE id=$1 RETURNING ${returning}`,
        [id, context.actor_user_id],
      )
    ).rows[0];
    await record(client, "close", current, closed, context);
    return closed;
  });
}

async function validateReady(client: Client, current: Loan) {
  // Validate before approval as well: approved terms cannot be edited in place.
  if (!current.starts_on || !current.due_on)
    invalid(
      "starts_on",
      "Informe as datas de início e devolução antes de aprovar ou ativar.",
    );
  if (!current.agreement_document_id || !current.insurance_document_id)
    invalid(
      "agreement_document_id",
      "Vincule o acordo e o seguro antes de aprovar ou ativar.",
    );
  await validateLinks(client, current);
  const items = (
    await client.query<LoanItem>(
      "SELECT * FROM loan_items WHERE loan_id=$1 AND voided_at IS NULL AND status <> 'cancelled' ORDER BY item_id FOR UPDATE",
      [current.id],
    )
  ).rows;
  if (!items.length)
    invalid("items", "Vincule pelo menos um item não cancelado ao empréstimo.");
  for (const item of items) {
    const found = await client.query(
      "SELECT id FROM collection_items WHERE id=$1 AND is_active=true AND deleted_at IS NULL FOR SHARE",
      [item.item_id],
    );
    if (!found.rows.length)
      invalid(
        "items",
        "Todos os itens do empréstimo devem estar ativos e não excluídos.",
      );
  }
}

function values(input: UpdateLoanInput) {
  return editableFields.map((field) => input[field]?.trim() || null);
}

async function lockLoan(client: Client, id: string) {
  const result = await client.query<Loan>(
    `SELECT ${returning} FROM loans WHERE id=$1 FOR UPDATE`,
    [id],
  );
  if (!result.rows[0]) throw notFound();
  return result.rows[0];
}

function requireDraft(current: Loan) {
  if (current.status !== "draft" || current.voided_at)
    invalid(
      "status",
      "Esta operação exige um empréstimo em rascunho e não invalidado.",
    );
}

async function record(
  client: Client,
  action: "create" | "update" | "cancel" | "approve" | "close",
  before: Loan | null,
  after: Loan,
  context: AuditContext,
) {
  await auditEvent.record(
    client,
    {
      entity_type: "loans",
      entity_id: after.id,
      action,
      before_data: before,
      after_data: after,
    },
    context,
  );
}

function validateInput(input: UpdateLoanInput, isUpdate = false) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    invalid("dados", "Informe um objeto com os dados do empréstimo.");
  if (
    Object.keys(input).some(
      (field) =>
        !editableFields.includes(field as (typeof editableFields)[number]),
    )
  )
    invalid("dados", "Informe apenas campos editáveis do empréstimo.");
  if (isUpdate && !editableFields.some((field) => input[field] !== undefined))
    throw new ValidationError({
      message: "Nenhum dado foi enviado para atualização.",
      action: "Informe ao menos um campo editável.",
    });
  if (
    (!isUpdate || input.purpose !== undefined) &&
    (typeof input.purpose !== "string" || !input.purpose.trim())
  )
    invalid("purpose", "Informe a finalidade do empréstimo.");
  if (
    (!isUpdate || input.direction !== undefined) &&
    !loanDirections.includes(input.direction!)
  )
    invalid("direction", "Informe incoming ou outgoing.");
  if (!isUpdate || input.counterparty_agent_id !== undefined)
    validateId(input.counterparty_agent_id, "counterparty_agent_id");
  for (const field of ["terms", "notes"] as const)
    if (
      input[field] !== undefined &&
      input[field] !== null &&
      typeof input[field] !== "string"
    )
      invalid(field, "Informe um texto ou null.");
  for (const field of [
    "contact_agent_id",
    "agreement_document_id",
    "insurance_document_id",
    "exhibition_id",
  ] as const)
    if (input[field] !== undefined && input[field] !== null)
      validateId(input[field], field);
  for (const field of ["starts_on", "due_on"] as const) {
    const value = input[field];
    if (value === undefined || value === null) continue;
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value.startsWith("0000") ||
      !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value
    )
      invalid(field, "Informe uma data válida no formato YYYY-MM-DD ou null.");
  }
}

function validateDates(input: UpdateLoanInput) {
  if (input.starts_on && input.due_on && input.due_on < input.starts_on)
    invalid(
      "due_on",
      "A devolução prevista não pode ser anterior ao início previsto.",
    );
}

async function validateLinks(client: Client, input: UpdateLoanInput) {
  for (const field of ["counterparty_agent_id", "contact_agent_id"] as const) {
    if (!input[field]) continue;
    const found = await client.query(
      "SELECT id FROM agents WHERE id=$1 AND deleted_at IS NULL AND is_active FOR SHARE",
      [input[field]],
    );
    if (!found.rows[0])
      invalid(field, "Selecione um agente ativo e não excluído.");
  }
  for (const field of [
    "agreement_document_id",
    "insurance_document_id",
  ] as const) {
    if (!input[field]) continue;
    const found = await client.query(
      "SELECT id FROM documents WHERE id=$1 AND deleted_at IS NULL FOR SHARE",
      [input[field]],
    );
    if (!found.rows[0]) invalid(field, "Selecione um documento não excluído.");
  }
  if (input.exhibition_id) {
    const found = await client.query(
      "SELECT id FROM exhibitions WHERE id=$1 AND deleted_at IS NULL AND status <> 'cancelled' FOR SHARE",
      [input.exhibition_id],
    );
    if (!found.rows[0])
      invalid(
        "exhibition_id",
        "Selecione uma exposição não excluída e não cancelada.",
      );
  }
}

function validateActor(context: AuditContext) {
  validateId(context?.actor_user_id, "actor_user_id");
  if (context.actor_type !== "user")
    invalid("actor_type", "Informe o usuário responsável pela operação.");
}

function validateId(value: unknown, field: string) {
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
    message: "Empréstimo não encontrado.",
    action: "Verifique se o identificador do empréstimo está correto.",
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

const loan = {
  create,
  findOneById,
  listAll,
  update,
  cancel,
  approve,
  activate,
  close,
};

export default loan;
