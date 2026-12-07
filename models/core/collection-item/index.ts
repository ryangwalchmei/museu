import auditEvent, { type AuditContext } from "models/audit-event";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import type { Client } from "pg";

export type CataloguingStatus = "minimal" | "in_progress" | "reviewed";
export type AccessionStatus =
  "not_accessioned" | "accessioned" | "deaccessioned";
export type PublicationStatus = "draft" | "published";

export interface CreateCollectionItemInput {
  title: string;
  collection_id?: string | null;
  category_id?: string | null;
  parent_item_id?: string | null;
  object_name?: string | null;
  description?: string | null;
  historical_context?: string | null;
  provenance_summary?: string | null;
  production_start_year?: number | null;
  production_end_year?: number | null;
  production_date_description?: string | null;
  production_place?: string | null;
  inscriptions?: string | null;
  cataloguing_status?: CataloguingStatus;
  accession_status?: AccessionStatus;
  publication_status?: PublicationStatus;
  is_featured?: boolean;
  internal_notes?: string | null;
  is_active?: boolean;
}

export type UpdateCollectionItemInput = Partial<CreateCollectionItemInput>;

export interface CollectionItem extends Required<CreateCollectionItemInput> {
  id: string;
  record_code: string;
  published_at: Date | null;
  published_by: string | null;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  deleted_by: string | null;
}

export interface ListCollectionItemsOptions {
  search?: string;
  collection_id?: string;
  category_id?: string;
  parent_item_id?: string;
  publication_status?: PublicationStatus;
  includeInactive?: boolean;
  publicOnly?: boolean;
}

const textLimits = {
  title: 255,
  object_name: 150,
  description: 2000,
  historical_context: 2000,
  provenance_summary: 2000,
  production_date_description: 2000,
  production_place: 2000,
  inscriptions: 2000,
  internal_notes: 2000,
} as const;

const inputFields = [
  ...Object.keys(textLimits),
  "collection_id",
  "category_id",
  "parent_item_id",
  "production_start_year",
  "production_end_year",
  "cataloguing_status",
  "accession_status",
  "publication_status",
  "is_featured",
  "is_active",
] as (keyof CreateCollectionItemInput)[];

async function create(
  input: CreateCollectionItemInput,
  userId?: string,
  context?: AuditContext,
) {
  validateInput(input);

  const values: Required<CreateCollectionItemInput> = {
    title: input.title.trim(),
    collection_id: input.collection_id ?? null,
    category_id: input.category_id ?? null,
    parent_item_id: input.parent_item_id ?? null,
    object_name: input.object_name?.trim() ?? null,
    description: input.description?.trim() ?? null,
    historical_context: input.historical_context?.trim() ?? null,
    provenance_summary: input.provenance_summary?.trim() ?? null,
    production_start_year: input.production_start_year ?? null,
    production_end_year: input.production_end_year ?? null,
    production_date_description:
      input.production_date_description?.trim() ?? null,
    production_place: input.production_place?.trim() ?? null,
    inscriptions: input.inscriptions?.trim() ?? null,
    cataloguing_status: input.cataloguing_status ?? "minimal",
    accession_status: input.accession_status ?? "not_accessioned",
    publication_status: input.publication_status ?? "draft",
    is_featured: input.is_featured ?? false,
    internal_notes: input.internal_notes?.trim() ?? null,
    is_active: input.is_active ?? true,
  };

  validateState(values);

  const published = values.publication_status === "published";

  if (published) validateId(userId, "published_by");

  return runItemTransaction(async (client) => {
    await validateLinks(client, values);

    const sequence = await client.query<{ number: string }>(
      "SELECT nextval('collection_items_record_code_seq')::text AS number",
    );
    const recordCode = `MF-${sequence.rows[0].number.padStart(6, "0")}`;

    const result = await client.query<CollectionItem>(
      `INSERT INTO collection_items (
        record_code, title, collection_id,
        category_id, parent_item_id, object_name, description,
        historical_context, provenance_summary, production_start_year, production_end_year,
        production_date_description, production_place, inscriptions, cataloguing_status,
        accession_status, publication_status, is_featured, internal_notes,
        is_active, published_at, published_by
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22
      ) RETURNING *`,
      [
        recordCode,
        values.title,
        values.collection_id,
        values.category_id,
        values.parent_item_id,
        values.object_name,
        values.description,
        values.historical_context,
        values.provenance_summary,
        values.production_start_year,
        values.production_end_year,
        values.production_date_description,
        values.production_place,
        values.inscriptions,
        values.cataloguing_status,
        values.accession_status,
        values.publication_status,
        values.is_featured,
        values.internal_notes,
        values.is_active,
        published ? new Date() : null,
        published ? userId : null,
      ],
    );
    const item = result.rows[0];

    if (published) await recordPublication(client, item, "draft", userId!);

    await auditEvent.record(
      client,
      {
        entity_type: "collection_items",
        entity_id: item.id,
        action: "create",
        after_data: item,
      },
      context ??
        (userId
          ? { actor_type: "user", actor_user_id: userId }
          : { actor_type: "system" }),
    );

    if (published)
      await auditEvent.record(
        client,
        {
          entity_type: "collection_items",
          entity_id: item.id,
          action: "publish",
          after_data: item,
        },
        context ?? { actor_type: "user", actor_user_id: userId },
      );

    return item;
  });
}

async function findOneById(id: string) {
  validateId(id);

  const result = await database.query<CollectionItem>({
    text: "SELECT * FROM collection_items WHERE id = $1 AND deleted_at IS NULL",
    values: [id],
  });

  if (!result.rows[0])
    throw new NotFoundError({
      message: "Item do acervo não encontrado.",
      action: "Verifique se o identificador do item está correto.",
    });

  return result.rows[0];
}

async function listAll(options: ListCollectionItemsOptions = {}) {
  if (
    options.search !== undefined &&
    (typeof options.search !== "string" || options.search.length > 255)
  )
    throw new ValidationError({
      message: "Pesquisa de itens inválida.",
      action: "Informe um texto de até 255 caracteres.",
    });

  for (const field of [
    "collection_id",
    "category_id",
    "parent_item_id",
  ] as const)
    if (options[field] !== undefined) validateId(options[field], field);

  for (const field of ["includeInactive", "publicOnly"] as const)
    if (options[field] !== undefined && typeof options[field] !== "boolean")
      throw new ValidationError({
        message: `O campo ${field} é inválido.`,
        action: "Informe true ou false.",
      });

  if (
    options.publication_status !== undefined &&
    !["draft", "published"].includes(options.publication_status)
  )
    throw new ValidationError({
      message: "Status de publicação inválido.",
      action: "Informe draft ou published.",
    });

  const result = await database.query<CollectionItem>({
    text: `
    SELECT * FROM collection_items WHERE deleted_at IS NULL
      AND ($1::boolean OR is_active)
      AND (NOT $2::boolean OR (is_active AND publication_status = 'published'))
      AND ($3::text IS NULL OR strpos(lower(title || ' ' || record_code), lower($3)) > 0)
      AND ($4::uuid IS NULL OR collection_id = $4)
      AND ($5::uuid IS NULL OR category_id = $5)
      AND ($6::uuid IS NULL OR parent_item_id = $6)
      AND ($7::text IS NULL OR publication_status = $7)
    ORDER BY created_at DESC, id DESC`,
    values: [
      options.includeInactive ?? false,
      options.publicOnly ?? false,
      options.search?.trim() || null,
      options.collection_id ?? null,
      options.category_id ?? null,
      options.parent_item_id ?? null,
      options.publication_status ?? null,
    ],
  });

  return result.rows;
}

async function update(
  id: string,
  input: UpdateCollectionItemInput,
  userId?: string,
  context?: AuditContext,
) {
  validateId(id);

  validateInput(input, true);

  return runItemTransaction(async (client) => {
    const current = (
      await client.query<CollectionItem>(
        "SELECT * FROM collection_items WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [id],
      )
    ).rows[0];

    if (!current)
      throw new NotFoundError({
        message: "Item do acervo não encontrado.",
        action: "Verifique se o identificador do item está correto.",
      });

    if (
      input.accession_status !== undefined &&
      input.accession_status !== current.accession_status
    )
      await protectApprovedAcquisition(client, id);

    const next: CollectionItem = {
      ...current,
      title: input.title === undefined ? current.title : input.title.trim(),
      collection_id:
        input.collection_id === undefined
          ? current.collection_id
          : input.collection_id,
      category_id:
        input.category_id === undefined
          ? current.category_id
          : input.category_id,
      parent_item_id:
        input.parent_item_id === undefined
          ? current.parent_item_id
          : input.parent_item_id,
      object_name:
        input.object_name === undefined
          ? current.object_name
          : (input.object_name?.trim() ?? null),
      description:
        input.description === undefined
          ? current.description
          : (input.description?.trim() ?? null),
      historical_context:
        input.historical_context === undefined
          ? current.historical_context
          : (input.historical_context?.trim() ?? null),
      provenance_summary:
        input.provenance_summary === undefined
          ? current.provenance_summary
          : (input.provenance_summary?.trim() ?? null),
      production_start_year:
        input.production_start_year === undefined
          ? current.production_start_year
          : input.production_start_year,
      production_end_year:
        input.production_end_year === undefined
          ? current.production_end_year
          : input.production_end_year,
      production_date_description:
        input.production_date_description === undefined
          ? current.production_date_description
          : (input.production_date_description?.trim() ?? null),
      production_place:
        input.production_place === undefined
          ? current.production_place
          : (input.production_place?.trim() ?? null),
      inscriptions:
        input.inscriptions === undefined
          ? current.inscriptions
          : (input.inscriptions?.trim() ?? null),
      cataloguing_status:
        input.cataloguing_status === undefined
          ? current.cataloguing_status
          : input.cataloguing_status,
      accession_status:
        input.accession_status === undefined
          ? current.accession_status
          : input.accession_status,
      publication_status:
        input.publication_status === undefined
          ? current.publication_status
          : input.publication_status,
      is_featured:
        input.is_featured === undefined
          ? current.is_featured
          : input.is_featured,
      internal_notes:
        input.internal_notes === undefined
          ? current.internal_notes
          : (input.internal_notes?.trim() ?? null),
      is_active:
        input.is_active === undefined ? current.is_active : input.is_active,
    };

    validateState(next);

    await validateLinks(client, input, id);

    const publicationChanged =
      next.publication_status !== current.publication_status;

    if (publicationChanged) {
      validateId(userId, "published_by");

      next.published_at =
        next.publication_status === "published" ? new Date() : null;

      next.published_by =
        next.publication_status === "published" ? userId! : null;
    }

    const result = await client.query<CollectionItem>(
      `UPDATE collection_items SET
        record_code = $2,
        title = $3,
        collection_id = $4,
        category_id = $5,
        parent_item_id = $6,
        object_name = $7,
        description = $8,
        historical_context = $9,
        provenance_summary = $10,
        production_start_year = $11,
        production_end_year = $12,
        production_date_description = $13,
        production_place = $14,
        inscriptions = $15,
        cataloguing_status = $16,
        accession_status = $17,
        publication_status = $18,
        is_featured = $19,
        internal_notes = $20,
        is_active = $21,
        published_at = $22,
        published_by = $23,
        updated_at = now()
      WHERE id = $1 AND deleted_at IS NULL
      RETURNING *`,
      [
        id,
        next.record_code,
        next.title,
        next.collection_id,
        next.category_id,
        next.parent_item_id,
        next.object_name,
        next.description,
        next.historical_context,
        next.provenance_summary,
        next.production_start_year,
        next.production_end_year,
        next.production_date_description,
        next.production_place,
        next.inscriptions,
        next.cataloguing_status,
        next.accession_status,
        next.publication_status,
        next.is_featured,
        next.internal_notes,
        next.is_active,
        next.published_at,
        next.published_by,
      ],
    );
    const item = result.rows[0];

    if (!item)
      throw new NotFoundError({
        message: "Item do acervo não encontrado.",
        action: "Verifique se o identificador do item está correto.",
      });

    if (publicationChanged)
      await recordPublication(
        client,
        item,
        current.publication_status,
        userId!,
      );

    await auditEvent.record(
      client,
      {
        entity_type: "collection_items",
        entity_id: item.id,
        action: "update",
        before_data: current,
        after_data: item,
      },
      context ??
        (userId
          ? { actor_type: "user", actor_user_id: userId }
          : { actor_type: "system" }),
    );

    if (publicationChanged)
      await auditEvent.record(
        client,
        {
          entity_type: "collection_items",
          entity_id: item.id,
          action:
            item.publication_status === "published" ? "publish" : "unpublish",
          before_data: current,
          after_data: item,
        },
        context ?? { actor_type: "user", actor_user_id: userId },
      );

    return item;
  });
}

async function softDelete(
  id: string,
  userId: string,
  reason: string,
  context?: AuditContext,
) {
  validateId(id);

  validateId(userId, "deleted_by");

  auditEvent.validateReason(reason);

  return runItemTransaction(async (client) => {
    const current = (
      await client.query(
        "SELECT * FROM collection_items WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [id],
      )
    ).rows[0];

    if (!current)
      throw new NotFoundError({
        message: "Item do acervo não encontrado.",
        action: "Verifique se o identificador do item está correto.",
      });

    await protectApprovedAcquisition(client, id);

    const children = await client.query(
      "SELECT id FROM collection_items WHERE parent_item_id = $1 AND deleted_at IS NULL LIMIT 1",
      [id],
    );

    if (children.rows.length)
      throw new ValidationError({
        message: "O item possui componentes vinculados.",
        action:
          "Remova ou altere os vínculos dos componentes antes de excluir o item.",
      });

    const item = (
      await client.query<CollectionItem>(
        `UPDATE collection_items SET is_active = false, is_featured = false, deleted_at = now(), deleted_by = $2, updated_at = now() WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
        [id, userId],
      )
    ).rows[0];

    if (!item)
      throw new NotFoundError({
        message: "Item do acervo não encontrado.",
        action: "Verifique se o identificador do item está correto.",
      });

    await auditEvent.record(
      client,
      {
        entity_type: "collection_items",
        entity_id: item.id,
        action: "soft_delete",
        before_data: current,
        after_data: item,
      },
      { ...context, actor_type: "user", actor_user_id: userId, reason },
    );

    return item;
  });
}

function validateId(value: unknown, field = "id") {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  )
    throw new ValidationError({
      message: `O campo ${field} é inválido.`,
      action: "Informe um UUID válido.",
    });
}

function validateInput(input: UpdateCollectionItemInput, isUpdate = false) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ValidationError({
      message: "Dados do item são inválidos.",
      action: "Ajuste os dados enviados e tente novamente.",
    });

  if (isUpdate && !inputFields.some((key) => input[key] !== undefined))
    throw new ValidationError({
      message: "Nenhum dado foi enviado para atualização.",
      action: "Preencha os campos requeridos e tente novamente.",
    });

  for (const [field, max] of Object.entries(textLimits)) {
    const value = input[field as keyof typeof textLimits];
    const required = field === "title";

    if (value === undefined && (isUpdate || !required)) continue;

    if (value === null && !required) continue;

    if (typeof value !== "string" || !value.trim() || value.trim().length > max)
      throw new ValidationError({
        message: `O campo ${field} é inválido.`,
        action: `Informe um texto entre 1 e ${max} caracteres.`,
      });
  }

  for (const field of [
    "collection_id",
    "category_id",
    "parent_item_id",
  ] as const)
    if (input[field] !== undefined && input[field] !== null)
      validateId(input[field], field);

  for (const field of [
    "production_start_year",
    "production_end_year",
  ] as const) {
    const value = input[field];

    if (
      value !== undefined &&
      value !== null &&
      (!Number.isInteger(value) || value < -2147483648 || value > 2147483647)
    )
      throw new ValidationError({
        message: `O campo ${field} é inválido.`,
        action: "Informe um ano inteiro válido ou null.",
      });
  }

  for (const field of ["is_active", "is_featured"] as const)
    if (input[field] !== undefined && typeof input[field] !== "boolean")
      throw new ValidationError({
        message: `O campo ${field} é inválido.`,
        action: "Informe true ou false.",
      });

  for (const [field, values] of Object.entries({
    cataloguing_status: ["minimal", "in_progress", "reviewed"],
    accession_status: ["not_accessioned", "accessioned"],
    publication_status: ["draft", "published"],
  })) {
    const value =
      input[
        field as
          "cataloguing_status" | "accession_status" | "publication_status"
      ];

    if (value !== undefined && !values.includes(value))
      throw new ValidationError({
        message: `O campo ${field} é inválido.`,
        action: `Informe ${values.join(" ou ")}.`,
      });
  }
}

function validateState(item: UpdateCollectionItemInput) {
  if (
    item.production_start_year != null &&
    item.production_end_year != null &&
    item.production_start_year > item.production_end_year
  )
    throw new ValidationError({
      message: "Intervalo de produção inválido.",
      action: "O ano inicial deve ser menor ou igual ao ano final.",
    });

  if (item.is_featured && item.publication_status !== "published")
    throw new ValidationError({
      message: "Destaque exige publicação.",
      action: "Publique o item ou remova o destaque.",
    });
}

// Uma alteração por vez evita ciclos entre itens em edições simultâneas.
async function runItemTransaction<T>(
  operation: (client: Client) => Promise<T>,
) {
  const client = await database.getNewClient();

  try {
    await client.query("BEGIN");

    await client.query("SELECT pg_advisory_xact_lock(74193, 1)");

    const result = await operation(client);

    await client.query("COMMIT");

    return result;
  } catch (error) {
    await client.query("ROLLBACK");

    const failure = error as { code?: string; constraint?: string };

    if (failure.code === "23505") {
      throw new ValidationError({
        message: "O campo record_code já está em uso.",
        action:
          "Informe um código diferente. Códigos de itens excluídos permanecem reservados.",
      });
    }

    if (failure.code === "23503")
      throw new ValidationError({
        message: "Vínculo do item inválido.",
        action: "Verifique se os registros vinculados existem.",
      });

    throw error;
  } finally {
    await client.end();
  }
}

async function validateLinks(
  client: Client,
  input: UpdateCollectionItemInput,
  id?: string,
) {
  for (const [field, table] of [
    ["collection_id", "collections"],
    ["category_id", "categories"],
    ["parent_item_id", "collection_items"],
  ] as const) {
    const value = input[field];

    if (value == null) continue;

    const result = await client.query(
      `SELECT id FROM ${table} WHERE id = $1 AND deleted_at IS NULL`,
      [value],
    );

    if (!result.rows.length)
      throw new ValidationError({
        message: `O campo ${field} referencia um registro inexistente ou excluído.`,
        action: "Selecione um registro existente.",
      });
  }

  if (input.parent_item_id && id) {
    const result = await client.query(
      `
      WITH RECURSIVE ancestors AS (
        SELECT id, parent_item_id FROM collection_items WHERE id = $1
        UNION
        SELECT item.id, item.parent_item_id FROM collection_items item
        JOIN ancestors ON item.id = ancestors.parent_item_id
      ) SELECT id FROM ancestors WHERE id = $2`,
      [input.parent_item_id, id],
    );

    if (result.rows.length)
      throw new ValidationError({
        message: "A hierarquia do item contém um ciclo.",
        action:
          "Selecione um item superior que não seja o próprio item nem um descendente.",
      });
  }
}

async function recordPublication(
  client: Client,
  item: CollectionItem,
  previous: PublicationStatus,
  userId: string,
) {
  await client.query(
    `INSERT INTO collection_item_publication_events
    (collection_item_id, previous_status, publication_status, changed_by)
    VALUES ($1, $2, $3, $4)`,
    [item.id, previous, item.publication_status, userId],
  );
}

async function protectApprovedAcquisition(
  client: import("pg").Client,
  id: string,
) {
  const result = await client.query(
    "SELECT 1 FROM acquisition_items ai JOIN acquisitions a ON a.id=ai.acquisition_id WHERE ai.item_id=$1 AND a.approved_at IS NOT NULL LIMIT 1",
    [id],
  );
  if (result.rows.length)
    throw new ValidationError({
      message: "O item pertence a uma aquisição aprovada.",
      action:
        "Preserve o registro e utilize um procedimento formal para corrigir a incorporação ou dar baixa.",
    });
}

const collectionItem = { create, findOneById, listAll, update, softDelete };

export default collectionItem;
