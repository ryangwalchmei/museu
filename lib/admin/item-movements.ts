import type { ItemMovement } from "models/core/item-movement";

export type ItemMovementView = {
  [K in keyof ItemMovement]: ItemMovement[K] extends Date
    ? string
    : ItemMovement[K] extends Date | null
      ? string | null
      : ItemMovement[K];
};

export type MovementAction = "create" | "supersede" | "void";

export const movementActionLabels = {
  create: "Registrar movimentação",
  supersede: "Retificar movimentação",
  void: "Invalidar movimentação",
};

export function isItemMovement(value: unknown): value is ItemMovementView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    [
      "id",
      "item_id",
      "to_location_id",
      "moved_at",
      "reason",
      "authorized_by",
      "created_by",
      "updated_by",
      "created_at",
      "updated_at",
    ].every((field) => typeof item[field] === "string") &&
    typeof item.sequence_number === "number" &&
    Number.isInteger(item.sequence_number) &&
    item.sequence_number > 0 &&
    [
      "from_location_id",
      "performed_by_agent_id",
      "document_id",
      "notes",
      "voided_at",
      "voided_by",
      "void_reason",
      "supersedes_id",
    ].every((field) => item[field] === null || typeof item[field] === "string")
  );
}

// Match the museum's displayed dates independently of the browser's time zone.
export function movementDateInput(value: string) {
  return new Date(new Date(value).getTime() - 3 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19);
}
