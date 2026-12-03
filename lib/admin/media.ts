import { AdminRequestError } from "./client";
import type { MediaRecord } from "./types";

export const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
export const mediaTypeLabels = {
  image: "Imagem",
  audio: "Áudio",
  video: "Vídeo",
};
export const mediaTypeIcons = {
  image: "media",
  audio: "audio",
  video: "video",
} as const;

export function isMediaRecord(value: unknown): value is MediaRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    [
      "id",
      "storage_key",
      "original_filename",
      "mime_type",
      "checksum_sha256",
      "created_at",
      "updated_at",
    ].every((key) => typeof item[key] === "string") &&
    typeof item.media_type === "string" &&
    Object.hasOwn(mediaTypeLabels, item.media_type) &&
    typeof item.size_bytes === "string" &&
    /^\d+$/.test(item.size_bytes) &&
    typeof item.publication_allowed === "boolean" &&
    ["width_px", "height_px"].every(
      (key) =>
        item[key] === null ||
        (typeof item[key] === "number" &&
          Number.isInteger(item[key]) &&
          item[key] > 0),
    ) &&
    [
      "duration_seconds",
      "creator_agent_id",
      "captured_at",
      "credit_line",
      "rights_statement",
      "license_uri",
      "deleted_at",
    ].every((key) => item[key] === null || typeof item[key] === "string")
  );
}

export function formatMediaSize(value: string | number) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  const unit = bytes < 1024 * 1024 ? "KB" : "MB";
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(bytes / (unit === "KB" ? 1024 : 1024 * 1024))} ${unit}`;
}

export function validateMediaFile(file: Pick<File, "size" | "type"> | null) {
  if (!file) return "Selecione um arquivo para enviar.";
  if (!file.size) return "O arquivo está vazio. Selecione outro arquivo.";
  if (file.size > MAX_MEDIA_BYTES) return "O arquivo excede o limite de 50 MB.";
  if (file.type && !/^(image|audio|video)\//.test(file.type))
    return "Selecione uma imagem, um áudio ou um vídeo.";
  return "";
}

export type MediaMetadata = {
  original_filename?: string;
  creator_agent_id?: string | null;
  captured_at: string | null;
  credit_line: string | null;
  rights_statement: string | null;
  license_uri: string | null;
  publication_allowed: boolean;
};

export function createUploadBody(file: File, metadata: MediaMetadata) {
  const data = new FormData();
  data.append("file", file);
  // The server derives the filename and technical metadata from the file.
  for (const key of [
    "creator_agent_id",
    "captured_at",
    "credit_line",
    "rights_statement",
    "license_uri",
    "publication_allowed",
  ] as const) {
    const value = metadata[key];
    if (value !== undefined)
      data.append(key, value === null ? "" : String(value));
  }
  return data;
}

export async function mediaResponseError(response: Response, fallback: string) {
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
      "Esta mídia não está mais disponível. Atualize a listagem.",
      404,
    );
  if (response.status >= 500) return new Error(fallback);
  const body = await response.json().catch(() => null);
  return new AdminRequestError(
    typeof body?.message === "string" ? body.message : fallback,
    response.status,
  );
}

export async function getMediaDownloadUrl(
  id: string,
  signal: AbortSignal,
  attachment = false,
) {
  const response = await fetch(
    `/api/v1/media/${encodeURIComponent(id)}/download?expires_in=3600${attachment ? "&attachment=true" : ""}`,
    {
      credentials: "same-origin",
      cache: "no-store",
      signal,
    },
  );
  if (!response.ok)
    throw await mediaResponseError(
      response,
      "Não foi possível abrir o arquivo.",
    );
  const data: unknown = await response.json();
  if (
    !data ||
    typeof data !== "object" ||
    !("url" in data) ||
    typeof data.url !== "string"
  )
    throw new Error("Resposta inválida.");
  const url = new URL(data.url);
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw new Error("Endereço de arquivo inválido.");
  return url.href;
}
