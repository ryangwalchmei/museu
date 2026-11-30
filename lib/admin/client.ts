import {
  canAccessAdmin,
  type AdminViewer,
  type CollectionRecord,
} from "./types";

export class AdminRequestError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function verifyAdminSession(
  signal: AbortSignal,
  requiredFeature?:
    "create:collections" | "update:collections" | "remove:collections",
) {
  const response = await fetch("/api/v1/user", {
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });
  if (response.status === 401 || response.status === 403)
    throw new AdminRequestError(
      "Sua sessão expirou. Entre novamente para continuar.",
      401,
    );
  if (!response.ok)
    throw new AdminRequestError(
      "Não foi possível verificar seu acesso. Tente novamente.",
      response.status,
    );
  const viewer: AdminViewer = await response.json();
  if (
    !Array.isArray(viewer.features) ||
    !canAccessAdmin(viewer.features) ||
    (requiredFeature && !viewer.features.includes(requiredFeature))
  )
    throw new AdminRequestError(
      "Você não tem permissão para realizar esta ação.",
      403,
    );
  return viewer;
}

export function isCollectionRecord(value: unknown): value is CollectionRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    (item.description === null || typeof item.description === "string") &&
    typeof item.is_active === "boolean" &&
    typeof item.created_at === "string"
  );
}

export function formatCollectionDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "America/Fortaleza",
      }).format(date);
}
