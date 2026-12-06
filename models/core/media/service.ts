import type { AuditContext } from "models/audit-event";
import type { File } from "formidable";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

import { fileTypeFromBuffer } from "file-type";
import { parseBuffer } from "music-metadata";
import sharp from "sharp";

import { ValidationError } from "infra/errors";
import storage from "infra/storage";
import media, {
  type CreateMediaInput,
  type MediaType,
} from "models/core/media";

type CreateMediaMetadata = Pick<
  CreateMediaInput,
  | "creator_agent_id"
  | "captured_at"
  | "credit_line"
  | "rights_statement"
  | "license_uri"
  | "publication_allowed"
>;

async function create(
  file: File,
  metadata: CreateMediaMetadata = {},
  context?: AuditContext,
) {
  if (!file) {
    throw new ValidationError({
      message: "Arquivo não informado.",
      action: "Selecione um arquivo para continuar.",
    });
  }

  const buffer = await readFile(file.filepath);

  const fileType = await fileTypeFromBuffer(buffer);

  if (!fileType) {
    throw new ValidationError({
      message: "Não foi possível identificar o formato do arquivo.",
    });
  }

  const mediaType = fileType.mime.split("/")[0];

  if (!["image", "audio", "video"].includes(mediaType)) {
    throw new ValidationError({
      message: "Tipo de mídia não suportado.",
      action: "Envie uma imagem, áudio ou vídeo.",
    });
  }

  const mediaInput: CreateMediaInput = {
    ...metadata,
    storage_key: `media/${randomUUID()}.${fileType.ext}`,
    original_filename: file.originalFilename ?? `arquivo.${fileType.ext}`,
    media_type: mediaType as MediaType,
    mime_type: fileType.mime,
    size_bytes: buffer.length,
    checksum_sha256: createHash("sha256").update(buffer).digest("hex"),
    width_px: null,
    height_px: null,
    duration_seconds: null,
  };

  if (mediaType === "image") {
    const imageMetadata = await sharp(buffer).metadata();

    mediaInput.width_px = imageMetadata.width ?? null;
    mediaInput.height_px = imageMetadata.height ?? null;
  }

  if (mediaType === "audio") {
    const audioMetadata = await parseBuffer(buffer, {
      mimeType: fileType.mime,
      size: buffer.length,
    });

    mediaInput.duration_seconds = audioMetadata.format.duration ?? null;
  }

  await storage.upload({
    Key: mediaInput.storage_key,
    Body: buffer,
    ContentType: mediaInput.mime_type,
  });

  try {
    return await media.create(mediaInput, context);
  } catch (error) {
    try {
      await storage.delete(mediaInput.storage_key);
    } catch (cleanupError) {
      console.error("Erro ao remover arquivo órfão.", cleanupError);
    }

    throw error;
  }
}

const mediaService = {
  create,
};

export default mediaService;
