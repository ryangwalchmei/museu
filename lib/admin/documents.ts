import { AdminRequestError } from "./client";
import type { DocumentRecord } from "./types";
import type { DocumentMetadata } from "models/core/document";

export const accessLevelLabels = {
  internal: "Interno",
  restricted: "Restrito",
  public: "Público",
};
export const DOCUMENT_FILE_ACCEPT =
  ".pdf,.jpg,.jpeg,.png,.tif,.tiff,.webp,.docx,.xlsx,.pptx,.odt,.ods,.odp";

export function isDocumentRecord(value: unknown): value is DocumentRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    ["id", "title", "document_type", "created_at", "updated_at"].every(
      (key) => typeof item[key] === "string",
    ) &&
    typeof item.access_level === "string" &&
    Object.hasOwn(accessLevelLabels, item.access_level) &&
    [
      "reference_number",
      "document_date",
      "date_description",
      "author_agent_id",
      "storage_key",
      "external_url",
      "mime_type",
      "size_bytes",
      "checksum_sha256",
      "physical_location_id",
      "description",
      "deleted_at",
      "deleted_by",
    ].every((key) => item[key] === null || typeof item[key] === "string")
  );
}

export function isDocumentUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return (
      value.trim().length <= 2048 &&
      /^https?:\/\//i.test(value.trim()) &&
      ["http:", "https:"].includes(url.protocol) &&
      !!url.hostname &&
      !url.username &&
      !url.password &&
      !/\s/.test(value.trim())
    );
  } catch {
    return false;
  }
}

export function validateDocumentFile(file: Pick<File, "size" | "name"> | null) {
  if (!file) return "Selecione um arquivo para enviar.";
  if (!file.size) return "O arquivo está vazio. Selecione outro arquivo.";
  if (file.size > 50 * 1024 * 1024)
    return "O arquivo excede o limite de 50 MB.";
  if (
    !/\.(pdf|jpe?g|png|tiff?|webp|docx|xlsx|pptx|odt|ods|odp)$/i.test(file.name)
  )
    return "Selecione um dos formatos de documento aceitos.";
  return "";
}

export function createDocumentUpload(file: File, metadata: DocumentMetadata) {
  const form = new FormData();
  form.append("file", file);
  for (const key of [
    "title",
    "document_type",
    "reference_number",
    "document_date",
    "date_description",
    "author_agent_id",
    "external_url",
    "physical_location_id",
    "description",
    "access_level",
  ] as const) {
    const value = metadata[key];
    if (value !== undefined)
      form.append(key, value === null ? "" : String(value));
  }
  return form;
}

export async function documentResponseError(
  response: Response,
  fallback: string,
) {
  if (response.status === 401)
    return new AdminRequestError(
      "Sua sessão expirou. Entre novamente para continuar.",
      401,
    );
  if (response.status === 403)
    return new AdminRequestError(
      "Você não tem permissão para realizar esta ação.",
      403,
    );
  if (response.status === 404)
    return new AdminRequestError(
      "Este documento não está mais disponível. Atualize a listagem.",
      404,
    );
  if (response.status >= 500) return new Error(fallback);
  const body = await response.json().catch(() => null);
  return new AdminRequestError(
    typeof body?.message === "string" ? body.message : fallback,
    response.status,
  );
}

export async function getDocumentDownloadUrl(
  id: string,
  signal: AbortSignal,
  attachment = false,
) {
  const response = await fetch(
    `/api/v1/documents/${encodeURIComponent(id)}/download?expires_in=3600${attachment ? "&attachment=true" : ""}`,
    { credentials: "same-origin", cache: "no-store", signal },
  );
  if (!response.ok)
    throw await documentResponseError(
      response,
      "Não foi possível abrir o arquivo.",
    );
  const data = await response.json();
  if (typeof data?.url !== "string") throw new Error("Resposta inválida.");
  const url = new URL(data.url);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw new Error("Endereço inválido.");
  return url.href;
}
