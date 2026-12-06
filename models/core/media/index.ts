import auditEvent, { type AuditContext } from "models/audit-event";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";

export type MediaType = "image" | "audio" | "video";

export type Media = {
  id: string;
  storage_key: string;
  original_filename: string;
  media_type: MediaType;
  mime_type: string;
  size_bytes: string;
  checksum_sha256: string;
  width_px: number | null;
  height_px: number | null;
  duration_seconds: string | null;
  creator_agent_id: string | null;
  captured_at: Date | null;
  credit_line: string | null;
  rights_statement: string | null;
  license_uri: string | null;
  publication_allowed: boolean;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
};

export type CreateMediaInput = {
  storage_key: string;
  original_filename: string;
  media_type: MediaType;
  mime_type: string;
  size_bytes: number;
  checksum_sha256: string;
  width_px?: number | null;
  height_px?: number | null;
  duration_seconds?: number | null;
  creator_agent_id?: string | null;
  captured_at?: Date | string | null;
  credit_line?: string | null;
  rights_statement?: string | null;
  license_uri?: string | null;
  publication_allowed?: boolean | "true" | "false";
};

export type UpdateMediaInput = {
  original_filename?: string;
  creator_agent_id?: string | null;
  captured_at?: Date | string | null;
  credit_line?: string | null;
  rights_statement?: string | null;
  license_uri?: string | null;
  publication_allowed?: boolean | "true" | "false";
};

export type FindAllMediaOptions = {
  media_type?: MediaType;
  publication_allowed?: boolean | "true" | "false";
  creator_agent_id?: string;
  search?: string;
};

const mediaTypes: MediaType[] = ["image", "audio", "video"];

function mediaNotFound() {
  return new NotFoundError({
    message: "A mídia informada não foi encontrada.",
    action: "Verifique se o ID informado está correto.",
  });
}

function validateUuid(value: unknown, message: string) {
  if (
    typeof value !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    throw new ValidationError({
      message,
    });
  }
}

function validateMediaType(mediaType: MediaType) {
  if (!mediaTypes.includes(mediaType)) {
    throw new ValidationError({
      message: "Tipo de mídia inválido.",
      action: "Informe image, audio ou video.",
    });
  }
}

function validateOriginalFilename(filename: string) {
  if (typeof filename !== "string" || !filename.trim()) {
    throw new ValidationError({
      message: "Nome original do arquivo não informado.",
    });
  }
}

function validateDimensions(width?: number | null, height?: number | null) {
  if (
    width != null &&
    (!Number.isInteger(width) || width <= 0 || width > 2147483647)
  ) {
    throw new ValidationError({
      message: "Largura da mídia inválida.",
      action: "Informe um número inteiro positivo válido.",
    });
  }

  if (
    height != null &&
    (!Number.isInteger(height) || height <= 0 || height > 2147483647)
  ) {
    throw new ValidationError({
      message: "Altura da mídia inválida.",
      action: "Informe um número inteiro positivo válido.",
    });
  }
}

function validateDuration(duration?: number | null) {
  if (
    duration != null &&
    (!Number.isFinite(duration) || duration < 0 || duration > 999999999.999)
  ) {
    throw new ValidationError({
      message: "Duração da mídia inválida.",
      action:
        "Informe uma duração maior ou igual a zero e dentro do limite permitido.",
    });
  }
}

function normalizePublicationAllowed(value: unknown) {
  if (value === undefined) {
    return undefined;
  }

  if (value === true || value === "true") {
    return true;
  }

  if (value === false || value === "false") {
    return false;
  }

  throw new ValidationError({
    message: "Permissão de publicação inválida.",
    action: "Informe true ou false.",
  });
}

function normalizeOptionalText(
  value: unknown,
  field: string,
): string | null | undefined {
  if (value === undefined || value === null) {
    return value;
  }

  if (typeof value !== "string") {
    throw new ValidationError({
      message: `O campo ${field} é inválido.`,
      action: "Informe um texto válido.",
    });
  }

  return value.trim() || null;
}

function validateCapturedAt(capturedAt?: Date | string | null) {
  if (
    capturedAt != null &&
    ((typeof capturedAt !== "string" && !(capturedAt instanceof Date)) ||
      Number.isNaN(new Date(capturedAt).getTime()))
  ) {
    throw new ValidationError({
      message: "Data de produção da mídia inválida.",
    });
  }
}

async function validateCreatorAgent(creatorAgentId?: string | null) {
  if (creatorAgentId == null) {
    return;
  }

  validateUuid(creatorAgentId, "ID do agente criador inválido.");

  const result = await database.query({
    text: `
      SELECT id
      FROM agents
      WHERE id = $1
        AND deleted_at IS NULL
      LIMIT 1;
    `,
    values: [creatorAgentId],
  });

  if (!result.rows.length) {
    throw new ValidationError({
      message: "O agente criador informado não existe.",
      action: "Informe um agente válido.",
    });
  }
}

async function validateStorageKey(storageKey: string) {
  if (typeof storageKey !== "string" || !storageKey.trim()) {
    throw new ValidationError({
      message: "Chave de armazenamento não informada.",
    });
  }

  const result = await database.query({
    text: `
      SELECT id
      FROM media
      WHERE storage_key = $1
      LIMIT 1;
    `,
    values: [storageKey],
  });

  if (result.rows.length) {
    throw new ValidationError({
      message: "A chave de armazenamento informada já está em uso.",
      action: "Informe uma chave de armazenamento diferente.",
    });
  }
}

async function create(
  mediaInput: CreateMediaInput,
  context: AuditContext = { actor_type: "system" },
) {
  if (
    !mediaInput ||
    typeof mediaInput !== "object" ||
    Array.isArray(mediaInput)
  ) {
    throw new ValidationError({
      message: "Dados da mídia não informados.",
    });
  }

  validateOriginalFilename(mediaInput.original_filename);
  validateMediaType(mediaInput.media_type);

  if (
    typeof mediaInput.mime_type !== "string" ||
    mediaInput.mime_type.length > 150 ||
    !mediaInput.mime_type.startsWith(`${mediaInput.media_type}/`) ||
    !mediaInput.mime_type.split("/")[1]?.trim()
  ) {
    throw new ValidationError({
      message: "MIME type da mídia inválido.",
      action: "Informe um MIME type compatível com o tipo de mídia.",
    });
  }

  if (
    !Number.isSafeInteger(mediaInput.size_bytes) ||
    mediaInput.size_bytes <= 0
  ) {
    throw new ValidationError({
      message: "Tamanho do arquivo inválido.",
      action: "Informe um tamanho maior que zero.",
    });
  }

  if (
    typeof mediaInput.checksum_sha256 !== "string" ||
    !/^[a-fA-F0-9]{64}$/.test(mediaInput.checksum_sha256)
  ) {
    throw new ValidationError({
      message: "Checksum SHA-256 inválido.",
      action: "Informe um hash SHA-256 de 64 caracteres.",
    });
  }

  validateDimensions(mediaInput.width_px, mediaInput.height_px);

  validateDuration(mediaInput.duration_seconds);
  validateCapturedAt(mediaInput.captured_at);

  const publicationAllowed = normalizePublicationAllowed(
    mediaInput.publication_allowed,
  );

  const creditLine = normalizeOptionalText(
    mediaInput.credit_line,
    "credit_line",
  );

  const rightsStatement = normalizeOptionalText(
    mediaInput.rights_statement,
    "rights_statement",
  );

  const licenseUri = normalizeOptionalText(
    mediaInput.license_uri,
    "license_uri",
  );

  if (
    mediaInput.media_type === "audio" &&
    (mediaInput.width_px != null || mediaInput.height_px != null)
  ) {
    throw new ValidationError({
      message: "Mídias do tipo áudio não podem possuir dimensões.",
    });
  }

  if (
    mediaInput.media_type === "image" &&
    mediaInput.duration_seconds != null
  ) {
    throw new ValidationError({
      message: "Mídias do tipo imagem não podem possuir duração.",
    });
  }

  await validateStorageKey(mediaInput.storage_key);

  await validateCreatorAgent(mediaInput.creator_agent_id);

  try {
    const result = await auditEvent.runMutation<Media>(
      "media",
      "create",
      context,
      {
        text: `
        INSERT INTO media (
          storage_key,
          original_filename,
          media_type,
          mime_type,
          size_bytes,
          checksum_sha256,
          width_px,
          height_px,
          duration_seconds,
          creator_agent_id,
          captured_at,
          credit_line,
          rights_statement,
          license_uri,
          publication_allowed
        )
        VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15
        )
        RETURNING *;
      `,
        values: [
          mediaInput.storage_key,
          mediaInput.original_filename.trim(),
          mediaInput.media_type,
          mediaInput.mime_type,
          mediaInput.size_bytes,
          mediaInput.checksum_sha256.toLowerCase(),
          mediaInput.width_px ?? null,
          mediaInput.height_px ?? null,
          mediaInput.duration_seconds ?? null,
          mediaInput.creator_agent_id ?? null,
          mediaInput.captured_at ?? null,
          creditLine ?? null,
          rightsStatement ?? null,
          licenseUri ?? null,
          publicationAllowed ?? false,
        ],
      },
    );

    return result.rows[0];
  } catch (error) {
    const pgError = error as {
      code?: string;
      constraint?: string;
      cause?: {
        code?: string;
        constraint?: string;
      };
    };

    const databaseError = pgError.cause ?? pgError;

    if (
      databaseError.code === "23505" &&
      databaseError.constraint === "media_storage_key_key"
    ) {
      throw new ValidationError({
        message: "A chave de armazenamento informada já está em uso.",
        action: "Informe uma chave de armazenamento diferente.",
      });
    }

    throw error;
  }
}

async function findOneById(mediaId: string) {
  validateUuid(mediaId, "ID da mídia inválido.");

  const result = await database.query<Media>({
    text: `
      SELECT *
      FROM media
      WHERE id = $1
        AND deleted_at IS NULL
      LIMIT 1;
    `,
    values: [mediaId],
  });

  if (!result.rows.length) {
    throw mediaNotFound();
  }

  return result.rows[0];
}

async function findOneByStorageKey(storageKey: string) {
  if (typeof storageKey !== "string" || !storageKey.trim()) {
    throw new ValidationError({
      message: "Chave de armazenamento não informada.",
    });
  }

  const result = await database.query<Media>({
    text: `
      SELECT *
      FROM media
      WHERE storage_key = $1
        AND deleted_at IS NULL
      LIMIT 1;
    `,
    values: [storageKey],
  });

  if (!result.rows.length) {
    throw new NotFoundError({
      message: "A mídia informada não foi encontrada.",
      action: "Verifique a chave de armazenamento informada.",
    });
  }

  return result.rows[0];
}

async function listAll(options: FindAllMediaOptions = {}) {
  if (options.media_type !== undefined) {
    validateMediaType(options.media_type);
  }

  const publicationAllowed = normalizePublicationAllowed(
    options.publication_allowed,
  );

  if (options.creator_agent_id !== undefined) {
    validateUuid(options.creator_agent_id, "ID do agente criador inválido.");
  }

  if (options.search !== undefined && typeof options.search !== "string") {
    throw new ValidationError({
      message: "Filtro de pesquisa inválido.",
    });
  }

  const result = await database.query<Media>({
    text: `
      SELECT *
      FROM media
      WHERE deleted_at IS NULL
        AND (
          $1::text IS NULL
          OR media_type = $1
        )
        AND (
          $2::boolean IS NULL
          OR publication_allowed = $2
        )
        AND (
          $3::uuid IS NULL
          OR creator_agent_id = $3
        )
        AND (
          $4::text IS NULL
          OR strpos(
            lower(original_filename),
            lower($4::text)
          ) > 0
        )
      ORDER BY
        created_at DESC,
        updated_at DESC,
        id DESC;
    `,
    values: [
      options.media_type ?? null,
      publicationAllowed ?? null,
      options.creator_agent_id ?? null,
      options.search?.trim() || null,
    ],
  });

  return result.rows;
}

async function update(
  mediaId: string,
  mediaInput: UpdateMediaInput,
  context: AuditContext = { actor_type: "system" },
) {
  if (
    !mediaInput ||
    typeof mediaInput !== "object" ||
    Array.isArray(mediaInput)
  ) {
    throw new ValidationError({
      message: "Dados da mídia não informados.",
    });
  }

  const currentMedia = await findOneById(mediaId);

  if (mediaInput.original_filename !== undefined) {
    validateOriginalFilename(mediaInput.original_filename);
  }

  validateCapturedAt(mediaInput.captured_at);

  const publicationAllowed = normalizePublicationAllowed(
    mediaInput.publication_allowed,
  );

  const creditLine = normalizeOptionalText(
    mediaInput.credit_line,
    "credit_line",
  );

  const rightsStatement = normalizeOptionalText(
    mediaInput.rights_statement,
    "rights_statement",
  );

  const licenseUri = normalizeOptionalText(
    mediaInput.license_uri,
    "license_uri",
  );

  if (mediaInput.creator_agent_id !== undefined) {
    await validateCreatorAgent(mediaInput.creator_agent_id);
  }

  const result = await auditEvent.runMutation<Media>(
    "media",
    "update",
    context,
    {
      text: `
      UPDATE media
      SET
        original_filename = $2,
        creator_agent_id = $3,
        captured_at = $4,
        credit_line = $5,
        rights_statement = $6,
        license_uri = $7,
        publication_allowed = $8,
        updated_at = now()
      WHERE id = $1
        AND deleted_at IS NULL
      RETURNING *;
    `,
      values: [
        mediaId,

        mediaInput.original_filename !== undefined
          ? mediaInput.original_filename.trim()
          : currentMedia.original_filename,

        mediaInput.creator_agent_id !== undefined
          ? mediaInput.creator_agent_id
          : currentMedia.creator_agent_id,

        mediaInput.captured_at !== undefined
          ? mediaInput.captured_at
          : currentMedia.captured_at,

        creditLine !== undefined ? creditLine : currentMedia.credit_line,

        rightsStatement !== undefined
          ? rightsStatement
          : currentMedia.rights_statement,

        licenseUri !== undefined ? licenseUri : currentMedia.license_uri,

        publicationAllowed ?? currentMedia.publication_allowed,
      ],
    },
    mediaId,
  );

  if (!result.rows.length) {
    throw mediaNotFound();
  }

  return result.rows[0];
}

async function softDelete(
  mediaId: string,
  context: AuditContext = { actor_type: "system" },
) {
  validateUuid(mediaId, "ID da mídia inválido.");

  const result = await auditEvent.runMutation<Media>(
    "media",
    "soft_delete",
    context,
    {
      text: `
      UPDATE media
      SET
        publication_allowed = false,
        deleted_at = now(),
        updated_at = now()
      WHERE id = $1
        AND deleted_at IS NULL
      RETURNING *;
    `,
      values: [mediaId],
    },
    mediaId,
  );

  if (!result.rows.length) {
    throw mediaNotFound();
  }

  return result.rows[0];
}

const media = {
  create,
  findOneById,
  findOneByStorageKey,
  listAll,
  update,
  softDelete,
};

export default media;
