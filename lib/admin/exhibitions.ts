import type { Exhibition } from "models/core/exhibition";
export { entryResponseError, formatEntryDate } from "./entry-records";

export type ExhibitionView = {
  [K in keyof Exhibition]: Exhibition[K] extends Date
    ? string
    : Exhibition[K] extends Date | null
      ? string | null
      : Exhibition[K];
};

export const exhibitionTypeLabels = {
  permanent: "Permanente",
  temporary: "Temporária",
  travelling: "Itinerante",
  virtual: "Virtual",
};

export const exhibitionStatusLabels = {
  draft: "Rascunho",
  scheduled: "Agendada",
  active: "Em andamento",
  finished: "Encerrada",
  cancelled: "Cancelada",
};

export function isExhibition(value: unknown): value is ExhibitionView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    [
      "id",
      "code",
      "title",
      "created_at",
      "updated_at",
      "created_by",
      "updated_by",
    ].every((key) => typeof item[key] === "string") &&
    typeof item.exhibition_type === "string" &&
    Object.hasOwn(exhibitionTypeLabels, item.exhibition_type) &&
    typeof item.status === "string" &&
    Object.hasOwn(exhibitionStatusLabels, item.status) &&
    typeof item.is_public === "boolean" &&
    [
      "description",
      "organizer_agent_id",
      "curator_agent_id",
      "location_id",
      "starts_on",
      "ends_on",
      "internal_notes",
      "deleted_at",
      "deleted_by",
      "cancelled_at",
      "cancelled_by",
      "cancellation_reason",
    ].every((key) => item[key] === null || typeof item[key] === "string")
  );
}
