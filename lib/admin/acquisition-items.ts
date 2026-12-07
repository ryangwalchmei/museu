import type { AcquisitionItem } from "models/core/acquisition-item";

export type AcquisitionItemView = {
  [K in keyof AcquisitionItem]: AcquisitionItem[K] extends Date
    ? string
    : AcquisitionItem[K] extends Date | null
      ? string | null
      : AcquisitionItem[K];
};
export type AcquisitionItemAction = "create" | "update" | "void";
export const acquisitionItemActionLabels = {
  create: "Vincular item",
  update: "Salvar vínculo",
  void: "Invalidar vínculo",
};
export interface AcquisitionItemOption {
  id: string;
  title: string;
  record_code: string;
  is_active: boolean;
  accession_status: string;
}
export function isAcquisitionItem(
  value: unknown,
): value is AcquisitionItemView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    [
      "id",
      "acquisition_id",
      "item_id",
      "created_at",
      "updated_at",
      "created_by",
      "updated_by",
    ].every((key) => typeof item[key] === "string") &&
    [
      "entry_item_id",
      "accessioned_on",
      "notes",
      "voided_at",
      "voided_by",
      "void_reason",
      "supersedes_id",
    ].every((key) => item[key] === null || typeof item[key] === "string")
  );
}
