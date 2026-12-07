import type { Client } from "pg";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import auditEvent, { type AuditContext } from "models/audit-event";

export interface CreateEntryItemInput {
  entry_id: string;
  item_id: string;
  condition_on_arrival?: string | null;
  completeness_notes?: string | null;
  notes?: string | null;
}
export type UpdateEntryItemInput = Partial<
  Pick<
    CreateEntryItemInput,
    "condition_on_arrival" | "completeness_notes" | "notes"
  >
>;
export interface EntryItem extends Required<CreateEntryItemInput> {
  id: string;
  outcome: "pending" | "accessioned" | "returned" | "other";
  resolved_at: Date | null;
  resolution_document_id: string | null;
  created_at: Date;
  updated_at: Date;
  created_by: string;
  updated_by: string;
  voided_at: Date | null;
  voided_by: string | null;
  void_reason: string | null;
  supersedes_id: string | null;
}
export interface ResolveEntryItemInput {
  outcome: "returned" | "other";
  resolved_at: string;
  resolution_document_id?: string | null;
}
const textFields = [
  "condition_on_arrival",
  "completeness_notes",
  "notes",
] as const;

async function create(input: CreateEntryItemInput, context: AuditContext) {
  validateInput(input);
  validateActor(context);
  return transaction(async (client) => {
    await lockEntry(client, input.entry_id);
    await validateItem(client, input.item_id);
    const created = await insert(client, input, context);
    await record(client, "create", null, created, context);
    return created;
  });
}

async function findOneById(id: string) {
  validateId(id, "id");
  const result = await database.query<EntryItem>({
    text: "SELECT * FROM entry_items WHERE id = $1",
    values: [id],
  });
  if (!result.rows[0]) throw notFound();
  return result.rows[0];
}

async function listAll(
  options: {
    entry_id?: string;
    item_id?: string;
    include_voided?: string;
  } = {},
) {
  if (options.entry_id !== undefined) validateId(options.entry_id, "entry_id");
  if (options.item_id !== undefined) validateId(options.item_id, "item_id");
  if (
    options.include_voided !== undefined &&
    !["true", "false"].includes(options.include_voided)
  )
    invalid("include_voided", "Informe true ou false.");
  const result = await database.query<EntryItem>({
    text: `SELECT * FROM entry_items WHERE ($1::uuid IS NULL OR entry_id = $1)
      AND ($2::uuid IS NULL OR item_id = $2) AND ($3::boolean OR voided_at IS NULL)
      ORDER BY created_at DESC, id DESC`,
    values: [
      options.entry_id ?? null,
      options.item_id ?? null,
      options.include_voided === "true",
    ],
  });
  return result.rows;
}

async function update(
  id: string,
  input: UpdateEntryItemInput,
  context: AuditContext,
) {
  validateId(id, "id");
  validateInput(input, true);
  validateActor(context);
  return transaction(async (client) => {
    const { current } = await lockCurrent(client, id);
    if (current.outcome !== "pending")
      invalid(
        "outcome",
        "Retifique o vínculo para corrigir um resultado já registrado.",
      );
    const next = {
      ...current,
      ...Object.fromEntries(
        Object.entries(input).filter(([, value]) => value !== undefined),
      ),
    };
    const result = await client.query<EntryItem>(
      `UPDATE entry_items SET condition_on_arrival = $2, completeness_notes = $3, notes = $4,
        updated_by = $5, updated_at = now() WHERE id = $1 RETURNING *`,
      [
        id,
        next.condition_on_arrival?.trim() ?? null,
        next.completeness_notes?.trim() ?? null,
        next.notes?.trim() ?? null,
        context.actor_user_id,
      ],
    );
    await record(client, "update", current, result.rows[0], context);
    return result.rows[0];
  });
}

async function resolve(
  id: string,
  input: ResolveEntryItemInput,
  context: AuditContext,
) {
  validateId(id, "id");
  validateActor(context);
  if (!input || !["returned", "other"].includes(input.outcome))
    invalid(
      "outcome",
      "Informe returned ou other. A incorporação exige o procedimento de aquisição.",
    );
  const date = input.resolved_at;
  if (
    typeof date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.test(
      date,
    ) ||
    !Number.isFinite(Date.parse(date)) ||
    date.startsWith("0000") ||
    new Date(`${date.slice(0, 10)}T00:00:00Z`).toISOString().slice(0, 10) !==
      date.slice(0, 10) ||
    Date.parse(date) > Date.now()
  )
    invalid(
      "resolved_at",
      "Informe uma data e hora válida, com fuso horário, que não esteja no futuro.",
    );
  if (input.resolution_document_id != null)
    validateId(input.resolution_document_id, "resolution_document_id");
  return transaction(async (client) => {
    const { current, entry } = await lockCurrent(client, id);
    if (entry.status !== "open" || !entry.received_at)
      invalid("entry_id", "Confirme o recebimento antes de resolver o item.");
    if (current.outcome !== "pending")
      invalid(
        "outcome",
        "Retifique o vínculo para corrigir um resultado já registrado.",
      );
    if (new Date(date) < entry.received_at)
      invalid(
        "resolved_at",
        "A resolução não pode ser anterior ao recebimento.",
      );
    if (input.resolution_document_id) {
      const document = await client.query(
        "SELECT id FROM documents WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
        [input.resolution_document_id],
      );
      if (!document.rows[0])
        invalid(
          "resolution_document_id",
          "Selecione um documento existente e não excluído.",
        );
    }
    const result = await client.query<EntryItem>(
      `UPDATE entry_items SET outcome = $2, resolved_at = $3, resolution_document_id = $4,
        updated_by = $5, updated_at = now() WHERE id = $1 RETURNING *`,
      [
        id,
        input.outcome,
        date,
        input.resolution_document_id ?? null,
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
    const { current } = await lockCurrent(client, id);
    if (current.outcome !== "pending")
      invalid(
        "outcome",
        "Retifique o vínculo para corrigir um resultado já registrado.",
      );
    return voidCurrent(client, current, reason as string, context);
  });
}

async function supersede(
  id: string,
  input: CreateEntryItemInput,
  reason: unknown,
  context: AuditContext,
) {
  validateId(id, "id");
  validateInput(input);
  validateActor(context);
  auditEvent.validateReason(reason);
  return transaction(async (client) => {
    const { current } = await lockCurrent(client, id);
    if (input.entry_id !== current.entry_id)
      invalid("entry_id", "O substituto deve pertencer à mesma entrada.");
    if (current.outcome === "accessioned")
      invalid(
        "outcome",
        "A correção da incorporação exige o procedimento de aquisição.",
      );
    await validateItem(client, input.item_id);
    await voidCurrent(client, current, reason as string, context);
    const replacement = await insert(client, input, context, current.id);
    await record(client, "supersede", current, replacement, {
      ...context,
      reason: reason as string,
    });
    return replacement;
  });
}

async function insert(
  client: Client,
  input: CreateEntryItemInput,
  context: AuditContext,
  supersedesId: string | null = null,
) {
  const result = await client.query<EntryItem>(
    `INSERT INTO entry_items (entry_id, item_id, condition_on_arrival, completeness_notes, notes,
      created_by, updated_by, supersedes_id) VALUES ($1,$2,$3,$4,$5,$6,$6,$7) RETURNING *`,
    [
      input.entry_id,
      input.item_id,
      input.condition_on_arrival?.trim() ?? null,
      input.completeness_notes?.trim() ?? null,
      input.notes?.trim() ?? null,
      context.actor_user_id,
      supersedesId,
    ],
  );
  return result.rows[0];
}

async function voidCurrent(
  client: Client,
  current: EntryItem,
  reason: string,
  context: AuditContext,
) {
  const result = await client.query<EntryItem>(
    `UPDATE entry_items SET voided_at = now(), voided_by = $2, void_reason = $3,
      updated_by = $2, updated_at = now() WHERE id = $1 RETURNING *`,
    [current.id, context.actor_user_id, reason.trim()],
  );
  await record(client, "void", current, result.rows[0], { ...context, reason });
  return result.rows[0];
}

async function lockEntry(client: Client, id: string) {
  const result = await client.query<{
    status: string;
    voided_at: Date | null;
    received_at: Date | null;
  }>(
    "SELECT status, voided_at, received_at FROM entry_records WHERE id = $1 FOR UPDATE",
    [id],
  );
  const entry = result.rows[0];
  if (!entry || entry.voided_at || !["draft", "open"].includes(entry.status))
    invalid(
      "entry_id",
      "Selecione uma entrada em rascunho ou aberta, que não esteja invalidada.",
    );
  return entry;
}

async function lockCurrent(client: Client, id: string) {
  // Always lock the parent before its links, also used by entry closure.
  const found = await client.query<EntryItem>(
    "SELECT * FROM entry_items WHERE id = $1",
    [id],
  );
  if (!found.rows[0]) throw notFound();
  const entry = await lockEntry(client, found.rows[0].entry_id);
  const current = (
    await client.query<EntryItem>(
      "SELECT * FROM entry_items WHERE id = $1 FOR UPDATE",
      [id],
    )
  ).rows[0];
  if (current.voided_at)
    invalid(
      "id",
      "O vínculo foi invalidado e está disponível apenas para consulta histórica.",
    );
  return { current, entry };
}

async function validateItem(client: Client, id: string) {
  const item = await client.query(
    "SELECT id FROM collection_items WHERE id = $1 AND deleted_at IS NULL AND is_active = true FOR SHARE",
    [id],
  );
  if (!item.rows[0])
    invalid("item_id", "Selecione um item ativo e não excluído.");
}

function validateInput(
  input: UpdateEntryItemInput | CreateEntryItemInput,
  updating = false,
) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    invalid("dados", "Informe um objeto com os dados do vínculo.");
  const fields: readonly string[] = updating
    ? textFields
    : ["entry_id", "item_id", ...textFields];
  if (Object.keys(input).some((key) => !fields.includes(key)))
    invalid("dados", "Informe apenas os campos editáveis do vínculo.");
  if (updating && !textFields.some((key) => input[key] !== undefined))
    invalid("dados", "Informe ao menos um campo editável.");
  if (!updating) {
    validateId((input as CreateEntryItemInput).entry_id, "entry_id");
    validateId((input as CreateEntryItemInput).item_id, "item_id");
  }
  for (const field of textFields) {
    if (
      input[field] != null &&
      (typeof input[field] !== "string" || input[field]!.trim().length > 10000)
    )
      invalid(field, "Informe um texto de até 10000 caracteres ou null.");
  }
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
    message: "Vínculo de entrada não encontrado.",
    action: "Verifique se o identificador do vínculo está correto.",
  });
}
async function record(
  client: Client,
  action: "create" | "update" | "void" | "supersede",
  before: EntryItem | null,
  after: EntryItem,
  context: AuditContext,
) {
  await auditEvent.record(
    client,
    {
      entity_type: "entry_items",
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
    if ((error as { code?: string; constraint?: string }).code === "23505")
      invalid(
        "item_id",
        "Este item já possui um vínculo válido nesta entrada ou o vínculo já foi substituído.",
      );
    throw error;
  } finally {
    await client.end();
  }
}
const entryItem = {
  create,
  findOneById,
  listAll,
  update,
  resolve,
  invalidate,
  supersede,
};

export default entryItem;
