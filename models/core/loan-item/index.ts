import type { Client } from "pg";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import auditEvent, { type AuditContext } from "models/audit-event";

export interface CreateLoanItemInput {
  loan_id: string;
  item_id: string;
  agreed_value?: string | null;
  currency?: string | null;
  special_conditions?: string | null;
}

export type UpdateLoanItemInput = Partial<
  Pick<CreateLoanItemInput, "agreed_value" | "currency" | "special_conditions">
>;

export interface LoanItem extends Required<CreateLoanItemInput> {
  id: string;
  status: "planned" | "dispatched" | "received" | "returned" | "cancelled";
  dispatched_at: Date | null;
  received_at: Date | null;
  returned_at: Date | null;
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

async function create(input: CreateLoanItemInput, context: AuditContext) {
  validateInput(input);
  validateActor(context);
  validateValue(input);
  return transaction(async (client) => {
    await lockLoan(client, input.loan_id, ["draft"]);
    await validateItem(client, input.item_id);
    const result = await client.query<LoanItem>(
      `INSERT INTO loan_items (loan_id, item_id, agreed_value, currency, special_conditions, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$6) RETURNING *`,
      [
        input.loan_id,
        input.item_id,
        input.agreed_value ?? null,
        input.currency ?? null,
        input.special_conditions?.trim() || null,
        context.actor_user_id,
      ],
    );
    await record(client, "create", null, result.rows[0], context);
    return result.rows[0];
  });
}

async function findOneById(id: string) {
  validateId(id, "id");
  const result = await database.query<LoanItem>({
    text: "SELECT * FROM loan_items WHERE id=$1",
    values: [id],
  });
  if (!result.rows[0]) throw notFound();
  return result.rows[0];
}

async function listAll(
  options: {
    loan_id?: string;
    item_id?: string;
    include_voided?: string;
  } = {},
) {
  if (options.loan_id !== undefined) validateId(options.loan_id, "loan_id");
  if (options.item_id !== undefined) validateId(options.item_id, "item_id");
  if (
    options.include_voided !== undefined &&
    !["true", "false"].includes(options.include_voided)
  )
    invalid("include_voided", "Informe true ou false.");
  const result = await database.query<LoanItem>({
    text: `SELECT * FROM loan_items
      WHERE ($1::uuid IS NULL OR loan_id=$1) AND ($2::uuid IS NULL OR item_id=$2)
      AND ($3::boolean OR voided_at IS NULL) ORDER BY created_at DESC, id DESC`,
    values: [
      options.loan_id ?? null,
      options.item_id ?? null,
      options.include_voided === "true",
    ],
  });
  return result.rows;
}

async function update(
  id: string,
  input: UpdateLoanItemInput,
  context: AuditContext,
) {
  validateId(id, "id");
  validateInput(input, true);
  validateActor(context);
  return transaction(async (client) => {
    const current = await lockCurrent(client, id, ["draft"]);
    requirePlanned(current);
    const next = {
      ...current,
      ...Object.fromEntries(
        Object.entries(input).filter(([, value]) => value !== undefined),
      ),
    };
    validateValue(next);
    await validateItem(client, current.item_id);
    const result = await client.query<LoanItem>(
      `UPDATE loan_items SET agreed_value=$2, currency=$3, special_conditions=$4,
       updated_by=$5, updated_at=now() WHERE id=$1 RETURNING *`,
      [
        id,
        next.agreed_value,
        next.currency,
        next.special_conditions?.trim() || null,
        context.actor_user_id,
      ],
    );
    await record(client, "update", current, result.rows[0], context);
    return result.rows[0];
  });
}

async function invalidate(id: string, reason: unknown, context: AuditContext) {
  validateId(id, "id");
  validateActor(context);
  auditEvent.validateReason(reason);
  return transaction(async (client) => {
    const current = await lockCurrent(client, id, ["draft"]);
    requirePlanned(current);
    const result = await client.query<LoanItem>(
      `UPDATE loan_items SET voided_at=now(), voided_by=$2, void_reason=$3, updated_by=$2, updated_at=now()
       WHERE id=$1 RETURNING *`,
      [id, context.actor_user_id, (reason as string).trim()],
    );
    await record(client, "void", current, result.rows[0], {
      ...context,
      reason: (reason as string).trim(),
    });
    return result.rows[0];
  });
}

async function cancel(id: string, reason: unknown, context: AuditContext) {
  validateId(id, "id");
  validateActor(context);
  auditEvent.validateReason(reason);
  return transaction(async (client) => {
    const current = await lockCurrent(client, id, [
      "draft",
      "approved",
      "active",
    ]);
    requirePlanned(current);
    const result = await client.query<LoanItem>(
      `UPDATE loan_items SET status='cancelled', cancelled_at=now(), cancelled_by=$2, cancellation_reason=$3,
       updated_by=$2, updated_at=now() WHERE id=$1 RETURNING *`,
      [id, context.actor_user_id, (reason as string).trim()],
    );
    await record(client, "cancel", current, result.rows[0], {
      ...context,
      reason: (reason as string).trim(),
    });
    return result.rows[0];
  });
}

async function dispatch(id: string, date: unknown, context: AuditContext) {
  return transition(id, date, "dispatched", context);
}

async function receive(id: string, date: unknown, context: AuditContext) {
  return transition(id, date, "received", context);
}

async function returnItem(id: string, date: unknown, context: AuditContext) {
  return transition(id, date, "returned", context);
}

async function transition(
  id: string,
  date: unknown,
  status: "dispatched" | "received" | "returned",
  context: AuditContext,
) {
  validateId(id, "id");
  validateActor(context);
  const field = {
    dispatched: "dispatched_at",
    received: "received_at",
    returned: "returned_at",
  }[status];
  if (
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 19) !== date.slice(0, 19) ||
    date.startsWith("0000") ||
    Date.parse(date) > Date.now()
  )
    invalid(field, "Informe uma data e hora UTC válida, não futura.");
  return transaction(async (client) => {
    const current = await lockCurrent(client, id, ["active"]);
    const previous = {
      dispatched: "planned",
      received: "dispatched",
      returned: "received",
    }[status];
    if (current.status !== previous)
      invalid("status", `Esta operação exige um item no estado ${previous}.`);
    if (status === "dispatched") await validateItem(client, current.item_id);
    const previousDate =
      status === "received"
        ? current.dispatched_at
        : status === "returned"
          ? current.received_at
          : null;
    if (previousDate && Date.parse(date) < previousDate.getTime())
      invalid(field, "A data não pode ser anterior à etapa precedente.");
    const result = await client.query<LoanItem>(
      `UPDATE loan_items SET status=$2, ${field}=$3, updated_by=$4, updated_at=now() WHERE id=$1 RETURNING *`,
      [id, status, date, context.actor_user_id],
    );
    await record(client, "update", current, result.rows[0], context);
    return result.rows[0];
  });
}

async function lockLoan(client: Client, id: string, statuses: string[]) {
  const found = await client.query(
    "SELECT status,voided_at FROM loans WHERE id=$1 FOR UPDATE",
    [id],
  );
  const parent = found.rows[0];
  if (!parent || parent.voided_at || !statuses.includes(parent.status))
    invalid(
      "loan_id",
      `Selecione um empréstimo não invalidado no estado: ${statuses.join(", ")}.`,
    );
}

async function lockCurrent(client: Client, id: string, statuses: string[]) {
  const found = await client.query<LoanItem>(
    "SELECT loan_id FROM loan_items WHERE id=$1",
    [id],
  );
  if (!found.rows[0]) throw notFound();
  // Always lock the parent first, including approval, cancellation and closing.
  await lockLoan(client, found.rows[0].loan_id, statuses);
  const current = (
    await client.query<LoanItem>(
      "SELECT * FROM loan_items WHERE id=$1 FOR UPDATE",
      [id],
    )
  ).rows[0];
  if (current.voided_at)
    invalid(
      "id",
      "O vínculo foi invalidado e está disponível apenas para consulta histórica.",
    );
  return current;
}

function requirePlanned(current: LoanItem) {
  if (current.status !== "planned")
    invalid(
      "status",
      "Esta operação exige um item planejado, ainda não expedido.",
    );
}

async function validateItem(client: Client, id: string) {
  const result = await client.query(
    "SELECT id FROM collection_items WHERE id=$1 AND deleted_at IS NULL AND is_active=true FOR SHARE",
    [id],
  );
  if (!result.rows[0])
    invalid("item_id", "Selecione um item ativo e não excluído.");
}

function validateInput(
  input: UpdateLoanItemInput | CreateLoanItemInput,
  updating = false,
) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    invalid("dados", "Informe um objeto com os dados do vínculo.");
  const editable = ["agreed_value", "currency", "special_conditions"];
  const fields = updating ? editable : ["loan_id", "item_id", ...editable];
  if (Object.keys(input).some((field) => !fields.includes(field)))
    invalid("dados", "Informe apenas os campos editáveis do vínculo.");
  if (!updating) {
    validateId((input as CreateLoanItemInput).loan_id, "loan_id");
    validateId((input as CreateLoanItemInput).item_id, "item_id");
  }
  if (
    input.agreed_value != null &&
    (typeof input.agreed_value !== "string" ||
      !/^(0|[1-9]\d{0,15})(\.\d{1,2})?$/.test(input.agreed_value))
  )
    invalid(
      "agreed_value",
      "Informe um valor não negativo como texto decimal, com até 16 inteiros e 2 casas decimais.",
    );
  if (
    input.currency != null &&
    (typeof input.currency !== "string" || !/^[A-Z]{3}$/.test(input.currency))
  )
    invalid(
      "currency",
      "Informe um código de moeda com três letras maiúsculas.",
    );
  if (
    input.special_conditions != null &&
    (typeof input.special_conditions !== "string" ||
      input.special_conditions.trim().length > 10000)
  )
    invalid(
      "special_conditions",
      "Informe um texto de até 10000 caracteres ou null.",
    );
}

function validateValue(input: UpdateLoanItemInput) {
  if ((input.agreed_value == null) !== (input.currency == null))
    invalid("currency", "Informe valor e moeda juntos ou deixe ambos vazios.");
}

function validateActor(context: AuditContext) {
  validateId(context.actor_user_id, "actor_user_id");
  if (context.actor_type !== "user")
    invalid(
      "actor_user_id",
      "Use um usuário autenticado para registrar a operação.",
    );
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
    message: "Vínculo de empréstimo não encontrado.",
    action: "Verifique se o identificador do vínculo está correto.",
  });
}

async function record(
  client: Client,
  action: "create" | "update" | "void" | "cancel",
  before: LoanItem | null,
  after: LoanItem,
  context: AuditContext,
) {
  await auditEvent.record(
    client,
    {
      entity_type: "loan_items",
      entity_id: after.id,
      action,
      before_data: before,
      after_data: after,
    },
    context,
  );
}

async function transaction<T>(operation: (client: Client) => Promise<T>) {
  const client = await database.getNewClient();
  try {
    await client.query("BEGIN");
    const result = await operation(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    if (
      (error as { code?: string; constraint?: string }).constraint ===
      "loan_items_active_unique"
    )
      invalid(
        "item_id",
        "Este item já possui um vínculo válido neste empréstimo.",
      );
    throw error;
  } finally {
    await client.end();
  }
}

const loanItem = {
  create,
  findOneById,
  listAll,
  update,
  invalidate,
  cancel,
  dispatch,
  receive,
  returnItem,
};

export default loanItem;
