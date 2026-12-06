import type { AuditContext } from "models/audit-event";
import type { File } from "formidable";
import { fileTypeFromBuffer } from "file-type";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { ValidationError } from "infra/errors";
import storage from "infra/storage";
import document, { type DocumentMetadata } from "models/core/document";

const supportedMimeTypes = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/tiff",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.oasis.opendocument.spreadsheet",
  "application/vnd.oasis.opendocument.presentation",
]);

async function create(
  file: File,
  metadata: DocumentMetadata,
  context?: AuditContext,
) {
  const buffer = await readFile(file.filepath);
  if (!buffer.length || buffer.length > 50 * 1024 * 1024) {
    throw new ValidationError({
      message: "Tamanho do arquivo inválido.",
      action: "Envie um arquivo não vazio de até 50 MB.",
    });
  }
  const type = await fileTypeFromBuffer(buffer).catch(() => undefined);
  if (!type || !supportedMimeTypes.has(type.mime)) {
    throw new ValidationError({
      message: "Formato de documento não suportado.",
      action:
        "Envie PDF, JPEG, PNG, TIFF, WebP, DOCX, XLSX, PPTX, ODT, ODS ou ODP.",
    });
  }
  const storageKey = `documents/${randomUUID()}.${type.ext}`;
  await storage.upload({
    Key: storageKey,
    Body: buffer,
    ContentType: type.mime,
  });
  try {
    return await document.create(
      {
        ...metadata,
        storage_key: storageKey,
        mime_type: type.mime,
        size_bytes: buffer.length,
        checksum_sha256: createHash("sha256").update(buffer).digest("hex"),
      },
      context,
    );
  } catch (error) {
    await storage.delete(storageKey).catch((cleanupError) => {
      console.error(
        "Erro ao remover arquivo órfão de documento.",
        cleanupError,
      );
    });
    throw error;
  }
}

const documentService = { create };

export default documentService;
