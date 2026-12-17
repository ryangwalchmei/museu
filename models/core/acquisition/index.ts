import acquisitionItem, {
  type AcquisitionItem,
  type CreateAcquisitionItemInput,
} from "models/core/acquisition-item";
import type { EntryItem } from "models/core/entry-item";
import type { CollectionItem } from "models/core/collection-item";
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

export type CreateAcquisitionWithItemsInput = CreateAcquisitionInput & {
  items?: Omit<CreateAcquisitionItemInput, "acquisition_id">[];
};

async function create(
  input: CreateAcquisitionWithItemsInput,
  context: AuditContext,
) {
  validateActor(context);
  if (!input || typeof input !== "object" || Array.isArray(input))
    invalid("dados", "Informe um objeto com os dados da aquisição.");
  const { items = [], ...fields } = input;
  validateInput(fields);
  if (!Array.isArray(items) || items.length > 100)
    invalid("items", "Informe uma lista de até 100 itens.");
  const selected = new Set<string>();
  for (const item of items) {
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      Object.keys(item).some(
        (key) =>
          !["item_id", "entry_item_id", "accessioned_on", "notes"].includes(
            key,
          ),
      )
    )
      invalid("items", "Informe apenas os dados editáveis de cada vínculo.");
    validateId(item.item_id, "item_id");
    const id = item.item_id.toLowerCase();
    if (selected.has(id))
      invalid("items", "Adicione cada item apenas uma vez à aquisição.");
    selected.add(id);
  }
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
    for (const item of [...items].sort((a, b) =>
      a.item_id.toLowerCase().localeCompare(b.item_id.toLowerCase()),
    )) {
      await acquisitionItem.createInTransaction(
        client,
        {
          ...item,
          acquisition_id: result.rows[0].id,
        },
        context,
      );
    }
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

async function approve(id: string, context: AuditContext) {
  validateId(id, "id");
  validateActor(context);
  return runTransaction(async (client) => {
    const current = await lockDraft(client, id);
    // Acquisition, entry parents, entry links, catalogue items: stable ordering
    // also serializes approval against entry resolution and closure.
    const links = (
      await client.query<AcquisitionItem>(
        "SELECT *, accessioned_on::text AS accessioned_on FROM acquisition_items WHERE acquisition_id=$1 AND voided_at IS NULL ORDER BY item_id FOR UPDATE",
        [id],
      )
    ).rows;
    if (!links.length)
      invalid(
        "acquisition_items",
        "Vincule ao menos um item válido antes de aprovar a aquisição.",
      );
    const entryIds = links.flatMap((link) =>
      link.entry_item_id ? [link.entry_item_id] : [],
    );
    const entryParents = (
      await client.query<{ entry_id: string }>(
        "SELECT DISTINCT entry_id FROM entry_items WHERE id=ANY($1::uuid[]) ORDER BY entry_id",
        [entryIds],
      )
    ).rows.map((entry) => entry.entry_id);
    const entries = (
      await client.query<{
        id: string;
        status: string;
        voided_at: Date | null;
        received_at: Date | null;
      }>(
        "SELECT id,status,voided_at,received_at FROM entry_records WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE",
        [entryParents],
      )
    ).rows;
    const entryLinks = (
      await client.query<EntryItem>(
        "SELECT * FROM entry_items WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE",
        [entryIds],
      )
    ).rows;
    const items = (
      await client.query<CollectionItem>(
        "SELECT * FROM collection_items WHERE id=ANY($1::uuid[]) ORDER BY id FOR UPDATE",
        [links.map((link) => link.item_id)],
      )
    ).rows;
    await validateLinks(client, current);
    const now = new Date();
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Fortaleza",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
    for (const link of links) {
      const item = items.find((item) => item.id === link.item_id);
      if (
        !item ||
        item.deleted_at ||
        !item.is_active ||
        item.accession_status !== "not_accessioned"
      )
        invalid(
          "item_id",
          "Todos os itens devem estar ativos, não excluídos e ainda não incorporados.",
        );
      if (link.accessioned_on && link.accessioned_on > today)
        invalid(
          "accessioned_on",
          "A data de incorporação não pode estar no futuro ao aprovar.",
        );
      // Historical approved links also prevent re-incorporation after an external status edit.
      const previous = await client.query(
        "SELECT 1 FROM acquisition_items ai JOIN acquisitions a ON a.id=ai.acquisition_id WHERE ai.item_id=$1 AND a.status='approved' LIMIT 1",
        [link.item_id],
      );
      if (previous.rows.length)
        invalid(
          "item_id",
          "Este item já foi incorporado por uma aquisição aprovada.",
        );
      const entryLink = entryLinks.find(
        (entry) => entry.id === link.entry_item_id,
      );
      if (link.entry_item_id) {
        const entry = entries.find((entry) => entry.id === entryLink?.entry_id);
        if (
          !entryLink ||
          entryLink.item_id !== link.item_id ||
          entryLink.voided_at ||
          entryLink.outcome !== "pending" ||
          !entry ||
          entry.voided_at ||
          entry.status !== "open" ||
          !entry.received_at
        )
          invalid(
            "entry_item_id",
            "Confirme o recebimento e selecione um vínculo pendente, não invalidado e do mesmo item.",
          );
        if (entry.received_at > now)
          invalid(
            "entry_item_id",
            "O recebimento não pode ser posterior à aprovação.",
          );
      }
      const updatedItem = (
        await client.query<CollectionItem>(
          "UPDATE collection_items SET accession_status='accessioned',updated_at=now() WHERE id=$1 RETURNING *",
          [link.item_id],
        )
      ).rows[0];
      await auditEvent.record(
        client,
        {
          entity_type: "collection_items",
          entity_id: item.id,
          action: "update",
          before_data: item,
          after_data: updatedItem,
        },
        context,
      );
      if (entryLink) {
        const updatedLink = (
          await client.query<EntryItem>(
            `UPDATE entry_items SET outcome='accessioned',resolved_at=$2,resolution_document_id=$3,updated_by=$4,updated_at=now()
           WHERE id=$1 RETURNING *`,
            [
              entryLink.id,
              now,
              current.title_document_id,
              context.actor_user_id,
            ],
          )
        ).rows[0];
        await auditEvent.record(
          client,
          {
            entity_type: "entry_items",
            entity_id: entryLink.id,
            action: "update",
            before_data: entryLink,
            after_data: updatedLink,
          },
          context,
        );
      }
    }
    const approved = (
      await client.query<Acquisition>(
        `UPDATE acquisitions SET status='approved',approved_at=$2,approved_by=$3,updated_by=$3,updated_at=now()
       WHERE id=$1 RETURNING *, acquisition_date::text AS acquisition_date`,
        [id, now, context.actor_user_id],
      )
    ).rows[0];
    await auditEvent.record(
      client,
      {
        entity_type: "acquisitions",
        entity_id: id,
        action: "approve",
        before_data: current,
        after_data: approved,
      },
      context,
    );
    return approved;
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

const acquisition = { create, findOneById, listAll, update, cancel, approve };
export default acquisition;
