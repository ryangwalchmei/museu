import { locationTypeLabels } from "./locations";
import {
  canAccessAdminFeature,
  type AdminFeature,
  type AdminViewer,
  type CollectionRecord,
  type CategoryRecord,
  type LocationRecord,
  type MaterialRecord,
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
  requiredFeature?: AdminFeature,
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
    !canAccessAdminFeature(viewer.features, requiredFeature)
  )
    throw new AdminRequestError(
      "Você não tem permissão para realizar esta ação.",
      403,
    );
  return viewer;
}

// Embedded forms require the mutation permission, not access to its list page.
export async function verifyEmbeddedAdminAction(
  signal: AbortSignal,
  feature: AdminFeature,
) {
  const viewer = await verifyAdminSession(signal);
  if (!viewer.features.includes(feature))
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

export function isCategoryRecord(value: unknown): value is CategoryRecord {
  if (!isCollectionRecord(value)) return false;
  const item = value as CategoryRecord;
  return (
    typeof item.code === "string" &&
    (item.parent_id === null || typeof item.parent_id === "string")
  );
}

export function isLocationRecord(value: unknown): value is LocationRecord {
  if (!isCategoryRecord(value)) return false;
  const item = value as LocationRecord;
  return (
    typeof item.location_type === "string" &&
    Object.hasOwn(locationTypeLabels, item.location_type) &&
    (item.address === null || typeof item.address === "string") &&
    (item.access_notes === null || typeof item.access_notes === "string")
  );
}

export { isAgentRecord } from "./agents";

export function isMaterialRecord(value: unknown): value is MaterialRecord {
  if (!isCollectionRecord(value)) return false;
  const item = value as MaterialRecord;
  return (
    (item.reference_uri === null || typeof item.reference_uri === "string") &&
    typeof item.updated_at === "string"
  );
}
