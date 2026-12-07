import type { Client } from "pg";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import auditEvent, { type AuditContext } from "models/audit-event";

export interface CreateItemMovementInput {
  item_id: string;
  to_location_id: string;
  moved_at: string;
  reason: string;
  performed_by_agent_id?: string | null;
  document_id?: string | null;
  notes?: string | null;
}

export type CorrectItemMovementInput = Partial<
  Omit<CreateItemMovementInput, "item_id">
>;

export interface ItemMovement extends Omit<
  Required<CreateItemMovementInput>,
  "moved_at"
> {
  id: string;
  sequence_number: number;
  from_location_id: string | null;
  moved_at: Date;
  authorized_by: string;
  created_by: string;
  updated_by: string;
  created_at: Date;
  updated_at: Date;
  voided_at: Date | null;
  voided_by: string | null;
  void_reason: string | null;
  supersedes_id: string | null;
}

async function create(input: CreateItemMovementInput, context: AuditContext) {
  validateInput(input);
  validateActor(context);
  return transaction(async (client) => {
    await lockItem(client, input.item_id, true);
    const previous = await currentForItem(client, input.item_id);
    await validateLinks(client, input);
    validateContinuity(input, previous);
    const sequence = await client.query<{ next: number }>(
      "SELECT COALESCE(MAX(sequence_number), 0) + 1 AS next FROM item_movements WHERE item_id=$1",
      [input.item_id],
    );
    const created = await insert(
      client,
      input,
      sequence.rows[0].next,
      previous?.to_location_id ?? null,
      null,
      context,
    );
    await record(client, "move", null, created, context);
    return created;
  });
}

async function findOneById(id: string) {
  validateId(id, "id");
  const result = await database.query<ItemMovement>({
    text: "SELECT * FROM item_movements WHERE id=$1",
    values: [id],
  });
  if (!result.rows[0]) throw notFound();
  return result.rows[0];
}

async function listAll(
  options: { item_id?: string; include_voided?: string } = {},
) {
  if (options.item_id !== undefined) validateId(options.item_id, "item_id");
  if (
    options.include_voided !== undefined &&
    !["true", "false"].includes(options.include_voided)
  )
    invalid("include_voided", "Informe true ou false.");
  const result = await database.query<ItemMovement>({
    text: `SELECT * FROM item_movements WHERE ($1::uuid IS NULL OR item_id=$1)
      AND ($2::boolean OR voided_at IS NULL) ORDER BY item_id, sequence_number DESC, created_at DESC, id DESC`,
    values: [options.item_id ?? null, options.include_voided === "true"],
  });
  return result.rows;
}

async function findCurrent(itemId: string) {
  validateId(itemId, "item_id");
  const result = await database.query<ItemMovement>({
    text: "SELECT * FROM item_movements WHERE item_id=$1 AND voided_at IS NULL ORDER BY sequence_number DESC LIMIT 1",
    values: [itemId],
  });
  return result.rows[0] ?? null;
}

async function invalidate(
  id: string,
  justification: unknown,
  context: AuditContext,
) {
  validateId(id, "id");
  validateActor(context);
  validateJustification(justification);
  return transaction(async (client) => {
    const current = await lockCurrent(client, id);
    const latest = await currentForItem(client, current.item_id);
    if (latest?.id !== id)
      invalid(
        "id",
        "Invalide apenas o último movimento válido ou retifique o registro preservando a continuidade.",
      );
    // Invalidating the latest movement restores the previous destination.
    if (current.from_location_id)
      await lockDestination(client, current.from_location_id, false);
    const voided = await markVoid(
      client,
      current,
      justification as string,
      context,
    );
    await record(client, "void", current, voided, {
      ...context,
      reason: justification as string,
    });
    return voided;
  });
}

async function supersede(
  id: string,
  input: CorrectItemMovementInput,
  justification: unknown,
  context: AuditContext,
) {
  validateId(id, "id");
  validateInput(input, true);
  validateActor(context);
  validateJustification(justification);
  return transaction(async (client) => {
    const current = await lockCurrent(client, id);
    const next: CreateItemMovementInput = {
      item_id: current.item_id,
      to_location_id: current.to_location_id,
      moved_at: current.moved_at.toISOString(),
      reason: current.reason,
      performed_by_agent_id: current.performed_by_agent_id,
      document_id: current.document_id,
      notes: current.notes,
      ...Object.fromEntries(
        Object.entries(input).filter(([, value]) => value !== undefined),
      ),
    };
    const neighbors = await client.query<ItemMovement>(
      "SELECT * FROM item_movements WHERE item_id=$1 AND voided_at IS NULL AND id<>$2 ORDER BY sequence_number",
      [current.item_id, id],
    );
    const previous = neighbors.rows
      .filter((row) => row.sequence_number < current.sequence_number)
      .at(-1);
    const following = neighbors.rows.find(
      (row) => row.sequence_number > current.sequence_number,
    );
    await validateLinks(client, next, current);
    validateContinuity(next, previous);
    if (
      following &&
      (next.to_location_id.toLowerCase() !== following.from_location_id ||
        new Date(next.moved_at) > following.moved_at)
    )
      invalid(
        "dados",
        "A retificação deve preservar a origem e a ordem cronológica do movimento seguinte.",
      );
    const voided = await markVoid(
      client,
      current,
      justification as string,
      context,
    );
    const auditContext = { ...context, reason: justification as string };
    await record(client, "void", current, voided, auditContext);
    const corrected = await insert(
      client,
      next,
      current.sequence_number,
      previous?.to_location_id ?? null,
      id,
      context,
    );
    await record(client, "supersede", current, corrected, auditContext);
    return corrected;
  });
}

async function lockItem(client: Client, id: string, requireActive: boolean) {
  const result = await client.query(
    "SELECT is_active, deleted_at FROM collection_items WHERE id=$1 FOR UPDATE",
    [id],
  );
  if (
    !result.rows[0] ||
    result.rows[0].deleted_at ||
    (requireActive && !result.rows[0].is_active)
  )
    invalid(
      "item_id",
      "Selecione um item não excluído e ativo para registrar uma movimentação.",
    );
}

async function lockCurrent(client: Client, id: string) {
  const found = await client.query<ItemMovement>(
    "SELECT * FROM item_movements WHERE id=$1",
    [id],
  );
  if (!found.rows[0]) throw notFound();
  await lockItem(client, found.rows[0].item_id, false);
  const current = (
    await client.query<ItemMovement>(
      "SELECT * FROM item_movements WHERE id=$1 FOR UPDATE",
      [id],
    )
  ).rows[0];
  if (current.voided_at)
    invalid(
      "id",
      "O movimento foi invalidado e está disponível apenas para consulta histórica.",
    );
  return current;
}

async function currentForItem(client: Client, id: string) {
  const result = await client.query<ItemMovement>(
    "SELECT * FROM item_movements WHERE item_id=$1 AND voided_at IS NULL ORDER BY sequence_number DESC LIMIT 1",
    [id],
  );
  return result.rows[0];
}

async function lockDestination(
  client: Client,
  id: string,
  requireActive: boolean,
) {
  const result = await client.query(
    "SELECT is_active,deleted_at FROM locations WHERE id=$1 FOR SHARE",
    [id],
  );
  if (
    !result.rows[0] ||
    result.rows[0].deleted_at ||
    (requireActive && !result.rows[0].is_active)
  )
    invalid(
      "to_location_id",
      "Selecione uma localização não excluída e ativa para o destino.",
    );
}

async function validateLinks(
  client: Client,
  input: CreateItemMovementInput,
  current?: ItemMovement,
) {
  await lockDestination(
    client,
    input.to_location_id,
    input.to_location_id !== current?.to_location_id,
  );
  if (
    input.performed_by_agent_id &&
    input.performed_by_agent_id !== current?.performed_by_agent_id
  ) {
    const result = await client.query(
      "SELECT id FROM agents WHERE id=$1 AND deleted_at IS NULL AND is_active=true FOR SHARE",
      [input.performed_by_agent_id],
    );
    if (!result.rows[0])
      invalid(
        "performed_by_agent_id",
        "Selecione um agente ativo e não excluído.",
      );
  }
  if (input.document_id && input.document_id !== current?.document_id) {
    const result = await client.query(
      "SELECT id FROM documents WHERE id=$1 AND deleted_at IS NULL FOR SHARE",
      [input.document_id],
    );
    if (!result.rows[0])
      invalid("document_id", "Selecione um documento não excluído.");
  }
}

function validateContinuity(
  input: CreateItemMovementInput,
  previous?: ItemMovement,
) {
  if (previous?.to_location_id === input.to_location_id.toLowerCase())
    invalid(
      "to_location_id",
      "O destino deve ser diferente da localização atual.",
    );
  if (previous && new Date(input.moved_at) < previous.moved_at)
    invalid(
      "moved_at",
      "Informe um momento igual ou posterior ao movimento anterior.",
    );
}

async function insert(
  client: Client,
  input: CreateItemMovementInput,
  sequence: number,
  from: string | null,
  supersedes: string | null,
  context: AuditContext,
) {
  const result = await client.query<ItemMovement>(
    `INSERT INTO item_movements
    (item_id,sequence_number,from_location_id,to_location_id,moved_at,reason,authorized_by,performed_by_agent_id,document_id,notes,created_by,updated_by,supersedes_id)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$7,$7,$11) RETURNING *`,
    [
      input.item_id,
      sequence,
      from,
      input.to_location_id,
      input.moved_at,
      input.reason.trim(),
      context.actor_user_id,
      input.performed_by_agent_id ?? null,
      input.document_id ?? null,
      input.notes?.trim() ?? null,
      supersedes,
    ],
  );
  return result.rows[0];
}

async function markVoid(
  client: Client,
  current: ItemMovement,
  reason: string,
  context: AuditContext,
) {
  const result = await client.query<ItemMovement>(
    "UPDATE item_movements SET voided_at=now(),voided_by=$2,void_reason=$3,updated_at=now(),updated_by=$2 WHERE id=$1 RETURNING *",
    [current.id, context.actor_user_id, reason.trim()],
  );
  return result.rows[0];
}

function validateInput(
  input: CorrectItemMovementInput | CreateItemMovementInput,
  correcting = false,
) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    invalid("dados", "Informe um objeto com os dados do movimento.");
  const editable = [
    "to_location_id",
    "moved_at",
    "reason",
    "performed_by_agent_id",
    "document_id",
    "notes",
  ];
  if (
    Object.keys(input).some(
      (key) => ![...editable, ...(correcting ? [] : ["item_id"])].includes(key),
    )
  )
    invalid("dados", "Informe apenas os campos editáveis do movimento.");
  if (correcting && !Object.values(input).some((value) => value !== undefined))
    invalid("dados", "Informe ao menos um campo para retificação.");
  if (!correcting)
    validateId((input as CreateItemMovementInput).item_id, "item_id");
  if (!correcting || input.to_location_id !== undefined)
    validateId(input.to_location_id, "to_location_id");
  for (const field of ["performed_by_agent_id", "document_id"] as const)
    if (input[field] != null) validateId(input[field], field);
  if (!correcting || input.reason !== undefined) {
    if (
      typeof input.reason !== "string" ||
      !input.reason.trim() ||
      input.reason.trim().length > 2000
    )
      invalid("reason", "Informe um motivo de até 2000 caracteres.");
  }
  if (
    input.notes != null &&
    (typeof input.notes !== "string" || input.notes.trim().length > 10000)
  )
    invalid("notes", "Informe um texto de até 10000 caracteres ou null.");
  if (!correcting || input.moved_at !== undefined) {
    const date = input.moved_at;
    if (
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.test(
        date,
      ) ||
      !Number.isFinite(Date.parse(date)) ||
      Date.parse(date) > Date.now() ||
      date.startsWith("0000")
    )
      invalid(
        "moved_at",
        "Informe uma data e hora válida, com fuso horário, que não esteja no futuro.",
      );
    const day = date.slice(0, 10);
    if (new Date(day).toISOString().slice(0, 10) !== day)
      invalid(
        "moved_at",
        "Informe uma data e hora válida, com fuso horário, que não esteja no futuro.",
      );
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

function validateJustification(reason: unknown) {
  auditEvent.validateReason(reason);
  if ((reason as string).trim().length > 2000)
    invalid(
      "justification",
      "Informe uma justificativa de até 2000 caracteres.",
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
    message: "Movimentação não encontrada.",
    action: "Verifique se o identificador da movimentação está correto.",
  });
}

async function record(
  client: Client,
  action: "move" | "void" | "supersede",
  before: ItemMovement | null,
  after: ItemMovement,
  context: AuditContext,
) {
  await auditEvent.record(
    client,
    {
      entity_type: "item_movements",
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
    throw error;
  } finally {
    await client.end();
  }
}

const itemMovement = {
  create,
  findOneById,
  listAll,
  findCurrent,
  invalidate,
  supersede,
};
export default itemMovement;
