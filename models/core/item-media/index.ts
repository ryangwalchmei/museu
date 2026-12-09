import auditEvent, { type AuditContext } from "models/audit-event";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import type { Client } from "pg";

export interface CreateItemMediaInput {
  item_id: string;
  media_asset_id: string;
  caption?: string | null;
  alt_text?: string | null;
  position?: number;
  is_cover?: boolean;
  is_public?: boolean;
}

export type UpdateItemMediaInput = Partial<
  Omit<CreateItemMediaInput, "item_id" | "media_asset_id">
>;

export interface ItemMedia extends Required<CreateItemMediaInput> {
  id: string;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  deleted_by: string | null;
}

export interface FindAllItemMediaOptions {
  item_id?: string;
  media_asset_id?: string;
  publicOnly?: boolean;
}

// Recheck publication at read time so withdrawn items and media stop appearing immediately.
const publicCondition = `im.is_public
  AND EXISTS (SELECT 1 FROM collection_items ci WHERE ci.id = im.item_id
    AND ci.deleted_at IS NULL AND ci.is_active AND ci.publication_status = 'published')
  AND EXISTS (SELECT 1 FROM media m WHERE m.id = im.media_asset_id
    AND m.deleted_at IS NULL AND m.publication_allowed
    AND (m.media_type <> 'image' OR length(btrim(im.alt_text)) > 0))`;

async function create(
  input: CreateItemMediaInput,
  context: AuditContext = { actor_type: "system" },
) {
  validateInput(input);

  return runTransaction(async (client) => {
    await validateLinks(client, input);

    const result = await client.query<ItemMedia>(
      `INSERT INTO item_media
        (item_id, media_asset_id, caption, alt_text, position, is_cover, is_public)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        input.item_id,
        input.media_asset_id,
        input.caption?.trim() ?? null,
        input.alt_text?.trim() ?? null,
        input.position ?? 0,
        input.is_cover ?? false,
        input.is_public ?? false,
      ],
    );

    await auditEvent.record(
      client,
      {
        entity_type: "item_media",
        entity_id: result.rows[0].id,
        action: "create",
        after_data: result.rows[0],
      },
      context,
    );

    return result.rows[0];
  });
}

async function findOneById(id: string, publicOnly = false) {
  validateId(id);

  const result = await database.query<ItemMedia>({
    text: `SELECT im.* FROM item_media im
           WHERE im.id = $1 AND im.deleted_at IS NULL AND (NOT $2::boolean OR (${publicCondition}))`,
    values: [id, publicOnly],
  });

  if (!result.rows[0])
    throw new NotFoundError({
      message: "Vínculo de mídia não encontrado.",
      action: "Verifique se o identificador está correto.",
    });

  return result.rows[0];
}

async function listAll(options: FindAllItemMediaOptions = {}) {
  for (const field of ["item_id", "media_asset_id"] as const) {
    if (options[field] !== undefined) validateId(options[field], field);
  }

  const result = await database.query<ItemMedia>({
    text: `SELECT im.* FROM item_media im
           WHERE im.deleted_at IS NULL
             AND ($1::uuid IS NULL OR im.item_id = $1)
             AND ($2::uuid IS NULL OR im.media_asset_id = $2)
             AND (NOT $3::boolean OR (${publicCondition}))
           ORDER BY im.position, im.created_at, im.id`,
    values: [
      options.item_id ?? null,
      options.media_asset_id ?? null,
      options.publicOnly ?? false,
    ],
  });

  return result.rows;
}

async function update(
  id: string,
  input: UpdateItemMediaInput,
  context: AuditContext = { actor_type: "system" },
) {
  validateId(id);
  validateInput(input, true);

  return runTransaction(async (client) => {
    // Serialize changes for the same item before locking individual links.
    // This also prevents two cover replacements from locking each other.
    await client.query(
      `SELECT id FROM collection_items
       WHERE id = (SELECT item_id FROM item_media WHERE id = $1)
       FOR UPDATE`,
      [id],
    );

    const current = (
      await client.query<ItemMedia>(
        "SELECT * FROM item_media WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [id],
      )
    ).rows[0];

    if (!current)
      throw new NotFoundError({
        message: "Vínculo de mídia não encontrado.",
        action: "Verifique se o identificador está correto.",
      });

    const next = {
      item_id: current.item_id,
      media_asset_id: current.media_asset_id,
      caption:
        input.caption === undefined
          ? current.caption
          : (input.caption?.trim() ?? null),
      alt_text:
        input.alt_text === undefined
          ? current.alt_text
          : (input.alt_text?.trim() ?? null),
      position: input.position ?? current.position,
      is_cover: input.is_cover ?? current.is_cover,
      is_public: input.is_public ?? current.is_public,
    };

    await validateLinks(client, next);

    if (next.is_cover) {
      const previous = (
        await client.query<ItemMedia>(
          `SELECT * FROM item_media
           WHERE item_id = $1 AND id <> $2 AND is_cover AND deleted_at IS NULL
           FOR UPDATE`,
          [current.item_id, id],
        )
      ).rows[0];

      if (previous) {
        const changed = await client.query<ItemMedia>(
          `UPDATE item_media SET is_cover = false, updated_at = now()
           WHERE id = $1 RETURNING *`,
          [previous.id],
        );

        await auditEvent.record(
          client,
          {
            entity_type: "item_media",
            entity_id: previous.id,
            action: "update",
            before_data: previous,
            after_data: changed.rows[0],
          },
          context,
        );
      }
    }

    const result = await client.query<ItemMedia>(
      `UPDATE item_media SET caption = $2, alt_text = $3, position = $4,
       is_cover = $5, is_public = $6, updated_at = now()
       WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
      [
        id,
        next.caption,
        next.alt_text,
        next.position,
        next.is_cover,
        next.is_public,
      ],
    );

    await auditEvent.record(
      client,
      {
        entity_type: "item_media",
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

async function reorder(
  input: { item_id: string; ids: string[] },
  context: AuditContext = { actor_type: "system" },
) {
  validateId(input?.item_id, "item_id");
  if (!Array.isArray(input?.ids)) {
    throw new ValidationError({
      message: "A ordem das mídias é inválida.",
      action: "Informe ids como uma lista de identificadores dos vínculos.",
    });
  }
  for (const id of input.ids) validateId(id, "ids");
  const ids = input.ids.map((id) => id.toLowerCase());
  if (new Set(ids).size !== ids.length) {
    throw new ValidationError({
      message: "A ordem contém vínculos repetidos.",
      action: "Informe cada vínculo uma única vez.",
    });
  }

  return runTransaction(async (client) => {
    // Use the same parent lock as updates so positions and covers cannot race.
    const item = await client.query(
      "SELECT id FROM collection_items WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
      [input.item_id],
    );
    if (!item.rows[0]) {
      throw new ValidationError({
        message: "Item do acervo inválido.",
        action: "Selecione um item existente e não excluído.",
      });
    }
    const current = (
      await client.query<ItemMedia>(
        "SELECT * FROM item_media WHERE item_id = $1 AND deleted_at IS NULL ORDER BY id FOR UPDATE",
        [input.item_id],
      )
    ).rows;
    const byId = new Map(current.map((row) => [row.id, row]));
    if (ids.length !== current.length || ids.some((id) => !byId.has(id))) {
      throw new ValidationError({
        message:
          "A lista de mídias do item foi alterada ou contém vínculos inválidos.",
        action:
          "Atualize a lista e envie todos os vínculos ativos deste item, uma única vez.",
      });
    }

    const ordered: ItemMedia[] = [];
    for (const [position, id] of ids.entries()) {
      const before = byId.get(id)!;
      if (before.position === position) {
        ordered.push(before);
        continue;
      }
      const result = await client.query<ItemMedia>(
        "UPDATE item_media SET position = $2, updated_at = now() WHERE id = $1 RETURNING *",
        [id, position],
      );
      await auditEvent.record(
        client,
        {
          entity_type: "item_media",
          entity_id: id,
          action: "update",
          before_data: before,
          after_data: result.rows[0],
        },
        context,
      );
      ordered.push(result.rows[0]);
    }
    return ordered;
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

  return runTransaction(async (client) => {
    const current = (
      await client.query<ItemMedia>(
        "SELECT * FROM item_media WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
        [id],
      )
    ).rows[0];

    if (!current)
      throw new NotFoundError({
        message: "Vínculo de mídia não encontrado.",
        action: "Verifique se o identificador está correto.",
      });

    const result = await client.query<ItemMedia>(
      `UPDATE item_media
       SET deleted_at = now(), deleted_by = $2, updated_at = now()
       WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
      [id, userId],
    );

    await auditEvent.record(
      client,
      {
        entity_type: "item_media",
        entity_id: id,
        action: "soft_delete",
        before_data: current,
        after_data: result.rows[0],
      },
      { ...context, actor_type: "user", actor_user_id: userId, reason },
    );

    return result.rows[0];
  });
}

function validateInput(input: Partial<CreateItemMediaInput>, isUpdate = false) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError({
      message: "Dados do vínculo de mídia são inválidos.",
      action: "Informe um objeto com os dados do vínculo.",
    });
  }

  if (
    isUpdate &&
    [
      input.caption,
      input.alt_text,
      input.position,
      input.is_cover,
      input.is_public,
    ].every((value) => value === undefined)
  ) {
    throw new ValidationError({
      message: "Nenhum dado foi enviado para atualização.",
      action: "Preencha os campos requeridos e tente novamente.",
    });
  }

  if (!isUpdate) {
    validateId(input.item_id, "item_id");
    validateId(input.media_asset_id, "media_asset_id");
  }

  for (const field of ["caption", "alt_text"] as const) {
    if (
      input[field] !== undefined &&
      input[field] !== null &&
      typeof input[field] !== "string"
    ) {
      throw new ValidationError({
        message: `O campo ${field} é inválido.`,
        action: `Informe um texto ou null para ${field}.`,
      });
    }
  }

  if (
    input.position !== undefined &&
    (typeof input.position !== "number" ||
      !Number.isInteger(input.position) ||
      input.position < 0 ||
      input.position > 2147483647)
  ) {
    throw new ValidationError({
      message: "O campo position é inválido.",
      action: "Informe um número inteiro entre 0 e 2147483647.",
    });
  }

  for (const field of ["is_cover", "is_public"] as const) {
    if (input[field] !== undefined && typeof input[field] !== "boolean") {
      throw new ValidationError({
        message: `O campo ${field} é inválido.`,
        action: `Informe true ou false para ${field}.`,
      });
    }
  }
}

function validateId(value: unknown, field = "id") {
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

async function validateLinks(client: Client, input: CreateItemMediaInput) {
  const item = (
    await client.query(
      "SELECT is_active, publication_status FROM collection_items WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
      [input.item_id],
    )
  ).rows[0];
  if (!item)
    throw new ValidationError({
      message: "Item do acervo inválido.",
      action: "Selecione um item existente e não excluído.",
    });

  const media = (
    await client.query(
      "SELECT media_type, publication_allowed FROM media WHERE id = $1 AND deleted_at IS NULL FOR SHARE",
      [input.media_asset_id],
    )
  ).rows[0];
  if (!media)
    throw new ValidationError({
      message: "Mídia inválida.",
      action: "Selecione uma mídia existente e não excluída.",
    });

  if (input.is_cover && media.media_type !== "image") {
    throw new ValidationError({
      message: "A capa deve ser uma imagem.",
      action: "Selecione uma mídia do tipo imagem para a capa.",
    });
  }

  if (input.is_public) {
    if (!item.is_active || item.publication_status !== "published")
      throw new ValidationError({
        message: "O item não está disponível para publicação.",
        action: "Publique e ative o item antes de tornar o vínculo público.",
      });
    if (!media.publication_allowed)
      throw new ValidationError({
        message: "A mídia não possui autorização de publicação.",
        action:
          "Autorize a publicação da mídia antes de tornar o vínculo público.",
      });
    if (media.media_type === "image" && !input.alt_text?.trim())
      throw new ValidationError({
        message: "Imagens públicas precisam de descrição acessível.",
        action: "Preencha alt_text antes de tornar o vínculo público.",
      });
  }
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

    const failure = error as { code?: string; constraint?: string };
    if (
      failure.code === "23505" &&
      failure.constraint === "item_media_active_unique"
    ) {
      throw new ValidationError({
        message: "Esta mídia já está vinculada ao item.",
        action: "Edite o vínculo existente ou selecione outra mídia.",
      });
    }
    if (
      failure.code === "23505" &&
      failure.constraint === "item_media_cover_unique"
    ) {
      throw new ValidationError({
        message: "O item já possui uma capa.",
        action: "Desmarque a capa atual antes de escolher outra imagem.",
      });
    }

    throw error;
  } finally {
    await client.end();
  }
}

const itemMedia = {
  create,
  findOneById,
  listAll,
  update,
  softDelete,
  reorder,
};

export default itemMedia;
