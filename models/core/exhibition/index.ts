import type { Client } from "pg";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import auditEvent, { type AuditContext } from "models/audit-event";

export const exhibitionTypes = [
  "permanent",
  "temporary",
  "travelling",
  "virtual",
] as const;
export const exhibitionStatuses = [
  "draft",
  "scheduled",
  "active",
  "finished",
  "cancelled",
] as const;

export interface CreateExhibitionInput {
  title: string;
  exhibition_type: (typeof exhibitionTypes)[number];
  description?: string | null;
  organizer_agent_id?: string | null;
  curator_agent_id?: string | null;
  location_id?: string | null;
  starts_on?: string | null;
  ends_on?: string | null;
  is_public?: boolean;
  internal_notes?: string | null;
}
export type UpdateExhibitionInput = Partial<CreateExhibitionInput>;
export interface Exhibition extends Required<CreateExhibitionInput> {
  id: string;
  code: string;
  status: (typeof exhibitionStatuses)[number];
  created_at: Date;
  updated_at: Date;
  created_by: string;
  updated_by: string;
  deleted_at: Date | null;
  deleted_by: string | null;
  cancelled_at: Date | null;
  cancelled_by: string | null;
  cancellation_reason: string | null;
}

const editableFields = [
  "title",
  "exhibition_type",
  "description",
  "organizer_agent_id",
  "curator_agent_id",
  "location_id",
  "starts_on",
  "ends_on",
  "is_public",
  "internal_notes",
] as const;
const returning = "*, starts_on::text AS starts_on, ends_on::text AS ends_on";
const publicCondition =
  "is_public AND status IN ('scheduled', 'active', 'finished')";

async function create(input: CreateExhibitionInput, context: AuditContext) {
  validateActor(context);
  validateInput(input);
  validateDates(input);
  return runTransaction(async (client) => {
    await validateLinks(client, input);
    const sequence = await client.query<{ number: string }>(
      "SELECT nextval('exhibitions_code_seq')::text AS number",
    );
    const code = `EX-${sequence.rows[0].number.padStart(6, "0")}`;
    const result = await client.query<Exhibition>(
      `INSERT INTO exhibitions (code, title, exhibition_type, description, organizer_agent_id, curator_agent_id,
        location_id, starts_on, ends_on, is_public, internal_notes, created_by, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12) RETURNING ${returning}`,
      [code, ...values(input), context.actor_user_id],
    );
    await record(client, "create", null, result.rows[0], context);
    return result.rows[0];
  });
}

async function findOneById(id: string, publicOnly = false) {
  validateId(id, "id");
  const result = await database.query<Exhibition>({
    text: `SELECT ${returning} FROM exhibitions WHERE id=$1 AND deleted_at IS NULL AND (NOT $2::boolean OR (${publicCondition}))`,
    values: [id, publicOnly],
  });
  if (!result.rows[0]) throw notFound();
  return result.rows[0];
}

async function listAll(
  options: {
    status?: string;
    exhibition_type?: string;
    search?: string;
    limit?: string;
    offset?: string;
    publicOnly?: boolean;
  } = {},
) {
  if (
    options.status !== undefined &&
    !exhibitionStatuses.includes(options.status as Exhibition["status"])
  )
    invalid(
      "status",
      "Informe draft, scheduled, active, finished ou cancelled.",
    );
  if (
    options.exhibition_type !== undefined &&
    !exhibitionTypes.includes(
      options.exhibition_type as Exhibition["exhibition_type"],
    )
  )
    invalid(
      "exhibition_type",
      "Informe permanent, temporary, travelling ou virtual.",
    );
  if (
    options.search !== undefined &&
    (typeof options.search !== "string" || options.search.length > 100)
  )
    invalid("search", "Informe um texto de até 100 caracteres.");
  const limit = pageNumber(options.limit, 50, 1, 100, "limit");
  const offset = pageNumber(options.offset, 0, 0, 2147483647, "offset");
  const result = await database.query<Exhibition>({
    text: `SELECT ${returning} FROM exhibitions WHERE deleted_at IS NULL
      AND ($1::text IS NULL OR status=$1) AND ($2::text IS NULL OR exhibition_type=$2)
      AND ($3::text IS NULL OR strpos(lower(code || ' ' || title), lower($3)) > 0)
      AND (NOT $4::boolean OR (${publicCondition})) ORDER BY created_at DESC, id DESC LIMIT $5 OFFSET $6`,
    values: [
      options.status ?? null,
      options.exhibition_type ?? null,
      options.search?.trim() || null,
      options.publicOnly ?? false,
      limit,
      offset,
    ],
  });
  return result.rows;
}

async function update(
  id: string,
  input: UpdateExhibitionInput,
  context: AuditContext,
) {
  validateId(id, "id");
  validateActor(context);
  validateInput(input, true);
  return runTransaction(async (client) => {
    const current = await lockExhibition(client, id);
    requirePlanning(current);
    const merged = {
      ...current,
      ...Object.fromEntries(
        Object.entries(input).filter(([, value]) => value !== undefined),
      ),
    };
    validateDates(merged);
    if (current.status === "scheduled" && !merged.starts_on)
      invalid("starts_on", "Uma exposição agendada precisa de data de início.");
    await validateLinks(client, merged);
    const result = await client.query<Exhibition>(
      `UPDATE exhibitions SET title=$2, exhibition_type=$3, description=$4, organizer_agent_id=$5,
        curator_agent_id=$6, location_id=$7, starts_on=$8, ends_on=$9, is_public=$10, internal_notes=$11,
        updated_by=$12, updated_at=now() WHERE id=$1 RETURNING ${returning}`,
      [id, ...values(merged), context.actor_user_id],
    );
    await record(client, "update", current, result.rows[0], context);
    return result.rows[0];
  });
}

async function schedule(id: string, context: AuditContext) {
  validateId(id, "id");
  validateActor(context);
  return runTransaction(async (client) => {
    const current = await lockExhibition(client, id);
    if (current.status !== "draft")
      invalid("status", "Somente exposições em rascunho podem ser agendadas.");
    if (!current.starts_on)
      invalid("starts_on", "Informe a data de início antes de agendar.");
    validateDates(current);
    await validateLinks(client, current);
    const result = await client.query<Exhibition>(
      `UPDATE exhibitions SET status='scheduled', updated_by=$2, updated_at=now() WHERE id=$1 RETURNING ${returning}`,
      [id, context.actor_user_id],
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
    const current = await lockExhibition(client, id);
    requirePlanning(current);
    const result = await client.query<Exhibition>(
      `UPDATE exhibitions SET status='cancelled', cancelled_at=now(), cancelled_by=$2, cancellation_reason=$3,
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

async function softDelete(id: string, reason: unknown, context: AuditContext) {
  validateId(id, "id");
  validateActor(context);
  auditEvent.validateReason(reason);
  return runTransaction(async (client) => {
    const current = await lockExhibition(client, id);
    if (current.status !== "draft")
      invalid("status", "Somente exposições em rascunho podem ser excluídas.");
    const result = await client.query<Exhibition>(
      `UPDATE exhibitions SET deleted_at=now(), deleted_by=$2, updated_by=$2, updated_at=now() WHERE id=$1 RETURNING ${returning}`,
      [id, context.actor_user_id],
    );
    await record(client, "soft_delete", current, result.rows[0], {
      ...context,
      reason: (reason as string).trim(),
    });
    return result.rows[0];
  });
}

function values(input: UpdateExhibitionInput) {
  return editableFields.map((field) =>
    field === "is_public"
      ? (input.is_public ?? false)
      : (input[field] as string | null | undefined)?.trim() || null,
  );
}

async function lockExhibition(client: Client, id: string) {
  const result = await client.query<Exhibition>(
    `SELECT ${returning} FROM exhibitions WHERE id=$1 AND deleted_at IS NULL FOR UPDATE`,
    [id],
  );
  if (!result.rows[0]) throw notFound();
  return result.rows[0];
}

function requirePlanning(current: Exhibition) {
  if (!["draft", "scheduled"].includes(current.status))
    invalid(
      "status",
      "Esta operação exige uma exposição em rascunho ou agendada.",
    );
}

async function record(
  client: Client,
  action: "create" | "update" | "cancel" | "soft_delete",
  before: Exhibition | null,
  after: Exhibition,
  context: AuditContext,
) {
  await auditEvent.record(
    client,
    {
      entity_type: "exhibitions",
      entity_id: after.id,
      action,
      before_data: before,
      after_data: after,
    },
    context,
  );
}

function validateInput(input: UpdateExhibitionInput, isUpdate = false) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    invalid("dados", "Informe um objeto com os dados da exposição.");
  if (
    Object.keys(input).some(
      (field) =>
        !editableFields.includes(field as (typeof editableFields)[number]),
    )
  )
    invalid("dados", "Informe apenas campos editáveis da exposição.");
  if (isUpdate && !editableFields.some((field) => input[field] !== undefined))
    throw new ValidationError({
      message: "Nenhum dado foi enviado para atualização.",
      action: "Informe ao menos um campo editável.",
    });
  if (
    (!isUpdate || input.title !== undefined) &&
    (typeof input.title !== "string" ||
      !input.title.trim() ||
      input.title.trim().length > 255)
  )
    invalid("title", "Informe um título entre 1 e 255 caracteres.");
  if (
    (!isUpdate || input.exhibition_type !== undefined) &&
    !exhibitionTypes.includes(input.exhibition_type!)
  )
    invalid(
      "exhibition_type",
      "Informe permanent, temporary, travelling ou virtual.",
    );
  for (const field of ["description", "internal_notes"] as const)
    if (
      input[field] !== undefined &&
      input[field] !== null &&
      typeof input[field] !== "string"
    )
      invalid(field, "Informe um texto ou null.");
  for (const field of [
    "organizer_agent_id",
    "curator_agent_id",
    "location_id",
  ] as const)
    if (input[field] !== undefined && input[field] !== null)
      validateId(input[field], field);
  for (const field of ["starts_on", "ends_on"] as const) {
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
  if (input.is_public !== undefined && typeof input.is_public !== "boolean")
    invalid("is_public", "Informe true ou false.");
}

function validateDates(input: UpdateExhibitionInput) {
  if (input.starts_on && input.ends_on && input.ends_on < input.starts_on)
    invalid("ends_on", "A data final não pode ser anterior à data inicial.");
}

async function validateLinks(client: Client, input: UpdateExhibitionInput) {
  for (const field of ["organizer_agent_id", "curator_agent_id"] as const) {
    if (!input[field]) continue;
    const found = await client.query(
      "SELECT id FROM agents WHERE id=$1 AND deleted_at IS NULL AND is_active FOR SHARE",
      [input[field]],
    );
    if (!found.rows[0])
      invalid(field, "Selecione um agente ativo e não excluído.");
  }
  if (input.location_id) {
    const found = await client.query(
      "SELECT id FROM locations WHERE id=$1 AND deleted_at IS NULL AND is_active FOR SHARE",
      [input.location_id],
    );
    if (!found.rows[0])
      invalid("location_id", "Selecione um local ativo e não excluído.");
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
    message: "Exposição não encontrada.",
    action: "Verifique se o identificador da exposição está correto.",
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
const exhibition = {
  create,
  findOneById,
  listAll,
  update,
  schedule,
  cancel,
  softDelete,
};
export default exhibition;
