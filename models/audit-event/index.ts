import {
  lockAccessChanges,
  countAccessManagers,
  ensureAccessManagerRemains,
} from "models/authorization/access-control";
import type { Client, QueryConfig, QueryResultRow } from "pg";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";

export const auditActions = [
  "create",
  "update",
  "soft_delete",
  "restore",
  "publish",
  "unpublish",
  "approve",
  "cancel",
  "void",
  "supersede",
  "move",
  "close",
] as const;

export interface AuditContext {
  actor_type: "user" | "system" | "migration";
  actor_user_id?: string;
  request_id?: string;
  reason?: string;
}

export interface AuditEvent {
  id: string;
  occurred_at: Date;
  actor_user_id: string | null;
  actor_username?: string | null;
  actor_type: AuditContext["actor_type"];
  action: (typeof auditActions)[number];
  entity_type: string;
  entity_id: string;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  reason: string | null;
  request_id: string | null;
}

// Explicit snapshots: new model fields are not automatically copied to the log.
// Free-text notes, credentials and user/session data are deliberately excluded.
const snapshotFields = {
  user_invitations: [
    "invited_features",
    "additional_features",
    "excluded_features",
    "id",
    "role_id",
    "invited_by",
    "accepted_user_id",
    "expires_at",
    "accepted_at",
    "revoked_at",
    "revoked_by",
    "last_sent_at",
    "created_at",
  ],
  roles: [
    "id",
    "code",
    "name",
    "description",
    "features",
    "is_system",
    "created_at",
    "updated_at",
  ],
  loan_items: [
    "id",
    "loan_id",
    "item_id",
    "status",
    "agreed_value",
    "currency",
    "dispatched_at",
    "received_at",
    "returned_at",
    "created_at",
    "updated_at",
    "created_by",
    "updated_by",
    "voided_at",
    "voided_by",
    "supersedes_id",
    "cancelled_at",
    "cancelled_by",
  ],
  item_movements: [
    "id",
    "item_id",
    "sequence_number",
    "from_location_id",
    "to_location_id",
    "moved_at",
    "authorized_by",
    "performed_by_agent_id",
    "document_id",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
    "voided_at",
    "voided_by",
    "supersedes_id",
  ],
  acquisition_items: [
    "id",
    "acquisition_id",
    "item_id",
    "entry_item_id",
    "accessioned_on",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
    "voided_at",
    "voided_by",
    "supersedes_id",
  ],
  loans: [
    "id",
    "loan_number",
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
    "status",
    "closed_at",
    "approved_at",
    "approved_by",
    "created_at",
    "updated_at",
    "created_by",
    "updated_by",
    "voided_at",
    "voided_by",
    "void_reason",
    "supersedes_id",
    "cancelled_at",
    "cancelled_by",
    "cancellation_reason",
  ],
  exhibitions: [
    "id",
    "code",
    "title",
    "description",
    "exhibition_type",
    "organizer_agent_id",
    "curator_agent_id",
    "location_id",
    "starts_on",
    "ends_on",
    "status",
    "is_public",
    "internal_notes",
    "created_at",
    "updated_at",
    "created_by",
    "updated_by",
    "deleted_at",
    "deleted_by",
    "cancelled_at",
    "cancelled_by",
    "cancellation_reason",
  ],
  acquisitions: [
    "id",
    "acquisition_number",
    "method",
    "source_agent_id",
    "acquisition_date",
    "status",
    "title_document_id",
    "approved_by",
    "approved_at",
    "total_amount",
    "currency",
    "created_by",
    "updated_by",
    "created_at",
    "updated_at",
    "voided_at",
    "voided_by",
    "supersedes_id",
    "cancelled_at",
    "cancelled_by",
  ],
  entry_items: [
    "id",
    "entry_id",
    "item_id",
    "outcome",
    "resolved_at",
    "resolution_document_id",
    "created_at",
    "updated_at",
    "created_by",
    "updated_by",
    "voided_at",
    "voided_by",
    "supersedes_id",
  ],
  entry_records: [
    "title",
    "id",
    "entry_number",
    "entry_reason",
    "depositor_agent_id",
    "owner_agent_id",
    "received_at",
    "received_by",
    "expected_return_date",
    "receipt_document_id",
    "status",
    "closed_at",
    "voided_at",
    "voided_by",
    "supersedes_id",
    "cancelled_at",
    "cancelled_by",
    "created_at",
    "updated_at",
  ],
  users: [
    "id",
    "username",
    "features",
    "role_id",
    "excluded_features",
    "additional_features",
    "banned_at",
    "banned_by",
  ],
  collections: [
    "id",
    "created_at",
    "updated_at",
    "deleted_at",
    "deleted_by",
    "name",
    "description",
    "is_active",
  ],
  categories: [
    "id",
    "created_at",
    "updated_at",
    "deleted_at",
    "deleted_by",
    "code",
    "name",
    "parent_id",
    "description",
    "is_active",
  ],
  materials: [
    "id",
    "created_at",
    "updated_at",
    "deleted_at",
    "deleted_by",
    "name",
    "description",
    "reference_uri",
    "is_active",
  ],
  agents: [
    "id",
    "created_at",
    "updated_at",
    "deleted_at",
    "deleted_by",
    "name",
    "agent_type",
    "alternative_names",
    "start_year",
    "end_year",
    "is_active",
  ],
  locations: [
    "id",
    "created_at",
    "updated_at",
    "deleted_at",
    "deleted_by",
    "name",
    "code",
    "parent_id",
    "location_type",
    "is_active",
  ],
  documents: [
    "id",
    "created_at",
    "updated_at",
    "deleted_at",
    "deleted_by",
    "title",
    "document_type",
    "reference_number",
    "document_date",
    "author_agent_id",
    "physical_location_id",
    "access_level",
    "mime_type",
    "size_bytes",
  ],
  media: [
    "id",
    "created_at",
    "updated_at",
    "deleted_at",
    "deleted_by",
    "original_filename",
    "media_type",
    "mime_type",
    "size_bytes",
    "width_px",
    "height_px",
    "duration_seconds",
    "creator_agent_id",
    "captured_at",
    "credit_line",
    "rights_statement",
    "publication_allowed",
  ],
  collection_items: [
    "id",
    "record_code",
    "title",
    "collection_id",
    "category_id",
    "parent_item_id",
    "object_name",
    "production_start_year",
    "production_end_year",
    "cataloguing_status",
    "accession_status",
    "publication_status",
    "published_at",
    "published_by",
    "is_featured",
    "is_active",
    "created_at",
    "updated_at",
    "deleted_at",
    "deleted_by",
  ],
  item_documents: [
    "id",
    "item_id",
    "document_id",
    "relationship_type",
    "notes",
    "created_at",
    "updated_at",
    "deleted_at",
    "deleted_by",
  ],
  item_media: [
    "id",
    "item_id",
    "media_asset_id",
    "caption",
    "alt_text",
    "position",
    "is_cover",
    "is_public",
    "created_at",
    "updated_at",
    "deleted_at",
    "deleted_by",
  ],
  item_agent_roles: [
    "id",
    "item_id",
    "agent_id",
    "role",
    "attribution_status",
    "start_year",
    "end_year",
    "date_description",
    "source_document_id",
    "notes",
    "created_at",
    "updated_at",
    "deleted_at",
    "deleted_by",
  ],
  item_identifiers: [
    "id",
    "item_id",
    "identifier_type",
    "value",
    "issuer_agent_id",
    "created_at",
    "updated_at",
    "deleted_at",
    "deleted_by",
  ],
} as const;

type EntityType = keyof typeof snapshotFields;

export interface RecordAuditEventInput {
  entity_type: EntityType;
  entity_id: string;
  action: AuditEvent["action"];
  before_data?: object | null;
  after_data?: object | null;
}

function snapshot(entity: EntityType, data?: object | null) {
  if (!data) return null;
  const source = data as Record<string, unknown>;
  const values: Record<string, unknown> = {};
  for (const field of snapshotFields[entity]) {
    const value = source[field];
    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      value instanceof Date ||
      (Array.isArray(value) && value.every((item) => typeof item === "string"))
    ) {
      values[field] = value;
    }
  }
  return values;
}

// The caller supplies the transaction used to change the audited entity.
async function record(
  client: Client,
  input: RecordAuditEventInput,
  context: AuditContext,
) {
  validateId(input.entity_id, "entity_id");
  if (!Object.hasOwn(snapshotFields, input.entity_type)) {
    throw new ValidationError({
      message: "Entidade de auditoria inválida.",
      action: "Utilize uma entidade com snapshot definido.",
    });
  }
  if (!auditActions.includes(input.action)) {
    throw new ValidationError({
      message: "Ação de auditoria inválida.",
      action: "Informe uma ação de auditoria válida.",
    });
  }
  if (!["user", "system", "migration"].includes(context.actor_type)) {
    throw new ValidationError({
      message: "Tipo de autor inválido.",
      action: "Informe user, system ou migration.",
    });
  }
  if (context.actor_type === "user" || context.actor_user_id !== undefined) {
    validateId(context.actor_user_id, "actor_user_id");
  }
  if (context.request_id !== undefined)
    validateId(context.request_id, "request_id");
  if (context.reason !== undefined && typeof context.reason !== "string") {
    throw new ValidationError({
      message: "Justificativa inválida.",
      action: "Informe um texto para a justificativa.",
    });
  }
  if (["soft_delete", "restore", "cancel", "void"].includes(input.action)) {
    validateReason(context.reason);
  }

  const result = await client.query<AuditEvent>(
    `INSERT INTO audit_events
      (actor_user_id, actor_type, action, entity_type, entity_id, before_data, after_data, reason, request_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
    [
      context.actor_user_id ?? null,
      context.actor_type,
      input.action,
      input.entity_type,
      input.entity_id,
      snapshot(input.entity_type, input.before_data),
      snapshot(input.entity_type, input.after_data),
      context.reason?.trim() || null,
      context.request_id ?? null,
    ],
  );
  return result.rows[0];
}

// Single-row mutations and their snapshots share one transaction and row lock.
// Table names come exclusively from the snapshot allowlist above.
async function runMutation<T extends QueryResultRow>(
  entity: EntityType,
  action: "create" | "update" | "soft_delete",
  context: AuditContext,
  query: QueryConfig,
  id?: string,
) {
  if (!Object.hasOwn(snapshotFields, entity))
    throw new Error("Invalid audit entity");
  const client = await database.getNewClient();
  try {
    await client.query("BEGIN");
    if (entity === "users") await lockAccessChanges(client);
    const managerCount =
      entity === "users" ? await countAccessManagers(client) : 0;
    const before = id
      ? (
          await client.query(
            `SELECT * FROM "${entity}" WHERE id = $1 FOR UPDATE`,
            [id],
          )
        ).rows[0]
      : null;
    const result = await client.query<T>(query);
    let after = result.rows[0];
    if (entity === "users" && before?.role_id) {
      if (JSON.stringify(before.features) !== JSON.stringify(after?.features)) {
        throw new ValidationError({
          message: "As permissões deste usuário são controladas pelo papel.",
          action:
            "Altere o papel ou as exclusões individuais pela operação de papéis.",
        });
      }
      const userResults = await client.query<T>({
        text: `
          SELECT
            users.*, effective_user_features(users) AS features
          FROM
            users
          WHERE
            id = $1
          ;`,
        values: [id],
      });
      after = userResults.rows[0];
      before.features = after.features;
      result.rows[0] = after;
    }
    if (entity === "users")
      await ensureAccessManagerRemains(client, managerCount);
    const permissionsChanged =
      entity !== "users" ||
      JSON.stringify([...(before?.features ?? [])].sort()) !==
        JSON.stringify([...(after?.features ?? [])].sort());
    if (after && permissionsChanged) {
      await record(
        client,
        {
          entity_type: entity,
          entity_id: after.id,
          action,
          before_data: before,
          after_data: after,
        },
        context,
      );
    }
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

function validateReason(reason: unknown): void {
  if (typeof reason !== "string" || !reason.trim()) {
    throw new ValidationError({
      message: "Justificativa obrigatória.",
      action: "Informe o motivo da operação.",
    });
  }
}

function validateId(value: unknown, field: string) {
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

interface ListOptions {
  actor_username?: string;
  start_date?: string;
  end_date?: string;
  entity_type?: string;
  entity_id?: string;
  actor_user_id?: string;
  action?: string;
  request_id?: string;
  limit?: string;
  offset?: string;
}

async function listAll(options: ListOptions = {}) {
  for (const field of ["entity_id", "actor_user_id", "request_id"] as const) {
    if (options[field] !== undefined) validateId(options[field], field);
  }
  for (const field of ["entity_type", "action", "actor_username"] as const) {
    if (
      options[field] !== undefined &&
      (typeof options[field] !== "string" || !options[field].trim())
    ) {
      throw new ValidationError({
        message: `O filtro ${field} é inválido.`,
        action: "Informe um texto não vazio para o filtro.",
      });
    }
  }
  for (const field of ["start_date", "end_date"] as const) {
    const value = options[field];
    if (value === undefined) continue;
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      value.startsWith("0000") ||
      !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value
    ) {
      throw new ValidationError({
        message: `O filtro ${field} é inválido.`,
        action: "Informe uma data válida no formato AAAA-MM-DD.",
      });
    }
  }
  if (
    options.start_date &&
    options.end_date &&
    options.start_date > options.end_date
  ) {
    throw new ValidationError({
      message: "Período inválido.",
      action: "A data inicial deve ser anterior ou igual à data final.",
    });
  }
  const limit = parsePage(options.limit, 50, 1, 100, "limit");
  const offset = parsePage(options.offset, 0, 0, 2147483647, "offset");
  const result = await database.query<AuditEvent>({
    text: `SELECT audit_events.*, users.username AS actor_username FROM audit_events
      LEFT JOIN users ON users.id = audit_events.actor_user_id
      WHERE ($1::text IS NULL OR entity_type = $1)
        AND ($2::uuid IS NULL OR entity_id = $2)
        AND ($3::uuid IS NULL OR actor_user_id = $3)
        AND ($4::text IS NULL OR action = $4)
        AND ($5::uuid IS NULL OR request_id = $5)
        AND ($8::text IS NULL OR strpos(lower(users.username), lower($8::text)) > 0)
        AND ($9::date IS NULL OR occurred_at >= ($9::date::timestamp AT TIME ZONE 'America/Fortaleza'))
        AND ($10::date IS NULL OR occurred_at < (($10::date + 1)::timestamp AT TIME ZONE 'America/Fortaleza'))
      ORDER BY occurred_at DESC, audit_events.id DESC LIMIT $6 OFFSET $7`,
    values: [
      options.entity_type?.trim() ?? null,
      options.entity_id ?? null,
      options.actor_user_id ?? null,
      options.action?.trim() ?? null,
      options.request_id ?? null,
      limit,
      offset,
      options.actor_username?.trim() ?? null,
      options.start_date ?? null,
      options.end_date ?? null,
    ],
  });
  return result.rows;
}

function parsePage(
  value: unknown,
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
  ) {
    throw new ValidationError({
      message: `O filtro ${field} é inválido.`,
      action: `Informe um inteiro entre ${min} e ${max}.`,
    });
  }
  return Number(value);
}

async function findOneById(id: string) {
  validateId(id, "id");
  const result = await database.query<AuditEvent>({
    text: `SELECT audit_events.*, users.username AS actor_username FROM audit_events
      LEFT JOIN users ON users.id = audit_events.actor_user_id
      WHERE audit_events.id = $1`,
    values: [id],
  });
  if (!result.rows[0])
    throw new NotFoundError({
      message: "Evento de auditoria não encontrado.",
      action: "Verifique se o identificador do evento está correto.",
    });
  return result.rows[0];
}

const auditEvent = {
  runMutation,
  record,
  listAll,
  findOneById,
  validateReason,
};

export default auditEvent;
