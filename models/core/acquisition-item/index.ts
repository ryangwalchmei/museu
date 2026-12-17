import type { Client } from "pg";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import auditEvent, { type AuditContext } from "models/audit-event";

export interface CreateAcquisitionItemInput {
  acquisition_id: string;
  item_id: string;
  entry_item_id?: string | null;
  accessioned_on?: string | null;
  notes?: string | null;
}
export type UpdateAcquisitionItemInput = Partial<
  Pick<CreateAcquisitionItemInput, "entry_item_id" | "accessioned_on" | "notes">
>;
export interface AcquisitionItem extends Required<CreateAcquisitionItemInput> {
  id: string;
  created_at: Date;
  updated_at: Date;
  created_by: string;
  updated_by: string;
  voided_at: Date | null;
  voided_by: string | null;
  void_reason: string | null;
  supersedes_id: string | null;
}

async function create(
  input: CreateAcquisitionItemInput,
  context: AuditContext,
) {
  return transaction((client) => createInTransaction(client, input, context));
}

// The caller owns BEGIN/COMMIT so a draft and its links can be saved atomically.
async function createInTransaction(
  client: Client,
  input: CreateAcquisitionItemInput,
  context: AuditContext,
) {
  validateInput(input);
  validateActor(context);
  await lockAcquisition(client, input.acquisition_id);
  await validateLinks(client, input);
  const result = await client.query<AcquisitionItem>(
    `INSERT INTO acquisition_items (acquisition_id, item_id, entry_item_id, accessioned_on, notes, created_by, updated_by)
     VALUES ($1,$2,$3,$4,$5,$6,$6) RETURNING *, accessioned_on::text AS accessioned_on`,
    [
      input.acquisition_id,
      input.item_id,
      input.entry_item_id ?? null,
      input.accessioned_on ?? null,
      input.notes?.trim() ?? null,
      context.actor_user_id,
    ],
  );
  await record(client, "create", null, result.rows[0], context);
  return result.rows[0];
}

async function findOneById(id: string) {
  validateId(id, "id");
  const result = await database.query<AcquisitionItem>({
    text: "SELECT *, accessioned_on::text AS accessioned_on FROM acquisition_items WHERE id=$1",
    values: [id],
  });
  if (!result.rows[0]) throw notFound();
  return result.rows[0];
}

async function listAll(
  options: {
    acquisition_id?: string;
    item_id?: string;
    include_voided?: string;
  } = {},
) {
  if (options.acquisition_id !== undefined)
    validateId(options.acquisition_id, "acquisition_id");
  if (options.item_id !== undefined) validateId(options.item_id, "item_id");
  if (
    options.include_voided !== undefined &&
    !["true", "false"].includes(options.include_voided)
  )
    invalid("include_voided", "Informe true ou false.");
  const result = await database.query<AcquisitionItem>({
    text: `SELECT *, accessioned_on::text AS accessioned_on FROM acquisition_items
      WHERE ($1::uuid IS NULL OR acquisition_id=$1) AND ($2::uuid IS NULL OR item_id=$2)
      AND ($3::boolean OR voided_at IS NULL) ORDER BY created_at DESC, id DESC`,
    values: [
      options.acquisition_id ?? null,
      options.item_id ?? null,
      options.include_voided === "true",
    ],
  });
  return result.rows;
}

async function update(
  id: string,
  input: UpdateAcquisitionItemInput,
  context: AuditContext,
) {
  validateId(id, "id");
  validateInput(input, true);
  validateActor(context);
  return transaction(async (client) => {
    const current = await lockCurrent(client, id);
    const next = {
      ...current,
      ...Object.fromEntries(
        Object.entries(input).filter(([, value]) => value !== undefined),
      ),
    };
    await validateLinks(client, next);
    const result = await client.query<AcquisitionItem>(
      `UPDATE acquisition_items SET entry_item_id=$2, accessioned_on=$3, notes=$4,
       updated_by=$5, updated_at=now() WHERE id=$1 RETURNING *, accessioned_on::text AS accessioned_on`,
      [
        id,
        next.entry_item_id,
        next.accessioned_on,
        next.notes?.trim() ?? null,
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
  if ((reason as string).trim().length > 2000)
    invalid("reason", "Informe uma justificativa de até 2000 caracteres.");
  return transaction(async (client) => {
    const current = await lockCurrent(client, id);
    const result = await client.query<AcquisitionItem>(
      `UPDATE acquisition_items SET voided_at=now(),voided_by=$2,void_reason=$3,updated_by=$2,updated_at=now()
       WHERE id=$1 RETURNING *, accessioned_on::text AS accessioned_on`,
      [id, context.actor_user_id, (reason as string).trim()],
    );
    await record(client, "void", current, result.rows[0], {
      ...context,
      reason: reason as string,
    });
    return result.rows[0];
  });
}

async function lockAcquisition(client: Client, id: string) {
  const found = await client.query(
    "SELECT status,voided_at FROM acquisitions WHERE id=$1 FOR UPDATE",
    [id],
  );
  const acquisition = found.rows[0];
  if (!acquisition || acquisition.status !== "draft" || acquisition.voided_at)
    invalid(
      "acquisition_id",
      "Selecione uma aquisição em rascunho e não invalidada.",
    );
}

async function lockCurrent(client: Client, id: string) {
  const found = await client.query<AcquisitionItem>(
    "SELECT * FROM acquisition_items WHERE id=$1",
    [id],
  );
  if (!found.rows[0]) throw notFound();
  await lockAcquisition(client, found.rows[0].acquisition_id);
  const current = (
    await client.query<AcquisitionItem>(
      "SELECT *, accessioned_on::text AS accessioned_on FROM acquisition_items WHERE id=$1 FOR UPDATE",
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

async function validateLinks(
  client: Client,
  input: CreateAcquisitionItemInput,
) {
  // Parent entry before its link and catalogue item, matching entry workflows.
  if (input.entry_item_id) {
    const found = await client.query(
      "SELECT entry_id FROM entry_items WHERE id=$1",
      [input.entry_item_id],
    );
    if (!found.rows[0])
      invalid(
        "entry_item_id",
        "Selecione um vínculo de entrada válido para o mesmo item.",
      );
    const entry = (
      await client.query(
        "SELECT status,voided_at FROM entry_records WHERE id=$1 FOR SHARE",
        [found.rows[0].entry_id],
      )
    ).rows[0];
    const link = (
      await client.query(
        "SELECT item_id,outcome,voided_at FROM entry_items WHERE id=$1 FOR SHARE",
        [input.entry_item_id],
      )
    ).rows[0];
    if (
      !entry ||
      entry.voided_at ||
      !["draft", "open"].includes(entry.status) ||
      link.item_id !== input.item_id ||
      link.voided_at ||
      link.outcome !== "pending"
    )
      invalid(
        "entry_item_id",
        "Selecione um vínculo pendente, não invalidado e do mesmo item, em uma entrada em rascunho ou aberta.",
      );
  }
  const item = (
    await client.query(
      "SELECT id FROM collection_items WHERE id=$1 AND deleted_at IS NULL AND is_active=true AND accession_status='not_accessioned' FOR SHARE",
      [input.item_id],
    )
  ).rows[0];
  if (!item)
    invalid(
      "item_id",
      "Selecione um item ativo, não excluído e ainda não incorporado.",
    );
}

function validateInput(
  input: UpdateAcquisitionItemInput | CreateAcquisitionItemInput,
  updating = false,
) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    invalid("dados", "Informe um objeto com os dados do vínculo.");
  const editable = ["entry_item_id", "accessioned_on", "notes"];
  const fields = updating
    ? editable
    : ["acquisition_id", "item_id", ...editable];
  if (Object.keys(input).some((key) => !fields.includes(key)))
    invalid("dados", "Informe apenas os campos editáveis do vínculo.");
  if (
    updating &&
    !editable.some(
      (key) => input[key as keyof UpdateAcquisitionItemInput] !== undefined,
    )
  )
    invalid("dados", "Informe ao menos um campo editável.");
  if (!updating) {
    validateId(
      (input as CreateAcquisitionItemInput).acquisition_id,
      "acquisition_id",
    );
    validateId((input as CreateAcquisitionItemInput).item_id, "item_id");
  }
  if (input.entry_item_id != null)
    validateId(input.entry_item_id, "entry_item_id");
  if (
    input.notes != null &&
    (typeof input.notes !== "string" || input.notes.trim().length > 10000)
  )
    invalid("notes", "Informe um texto de até 10000 caracteres ou null.");
  const date = input.accessioned_on;
  if (
    date != null &&
    (typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      date.startsWith("0000") ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date)
  )
    invalid("accessioned_on", "Informe uma data válida no formato AAAA-MM-DD.");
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
    message: "Vínculo de aquisição não encontrado.",
    action: "Verifique se o identificador do vínculo está correto.",
  });
}

async function record(
  client: Client,
  action: "create" | "update" | "void",
  before: AcquisitionItem | null,
  after: AcquisitionItem,
  context: AuditContext,
) {
  await auditEvent.record(
    client,
    {
      entity_type: "acquisition_items",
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
      "acquisition_items_active_unique"
    )
      invalid(
        "item_id",
        "Este item já possui um vínculo válido nesta aquisição.",
      );
    throw error;
  } finally {
    await client.end();
  }
}

const acquisitionItem = {
  create,
  createInTransaction,
  findOneById,
  listAll,
  update,
  invalidate,
};
export default acquisitionItem;
