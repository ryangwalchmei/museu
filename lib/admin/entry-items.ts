import type { EntryItem } from "models/core/entry-item";
export type EntryItemView = {
  [K in keyof EntryItem]: EntryItem[K] extends Date
    ? string
    : EntryItem[K] extends Date | null
      ? string | null
      : EntryItem[K];
};
export type EntryItemAction =
  "create" | "update" | "resolve" | "void" | "supersede";
export const entryOutcomeLabels = {
  pending: "Pendente",
  returned: "Devolvido",
  other: "Outro desfecho",
  accessioned: "Incorporado",
};
export const entryItemActionLabels = {
  create: "Vincular item",
  update: "Editar vínculo",
  resolve: "Registrar resolução",
  void: "Invalidar vínculo",
  supersede: "Retificar vínculo",
};
export function isEntryItem(value: unknown): value is EntryItemView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    [
      "id",
      "entry_id",
      "item_id",
      "created_by",
      "updated_by",
      "created_at",
      "updated_at",
    ].every((key) => typeof item[key] === "string") &&
    typeof item.outcome === "string" &&
    Object.hasOwn(entryOutcomeLabels, item.outcome) &&
    [
      "condition_on_arrival",
      "completeness_notes",
      "notes",
      "resolved_at",
      "resolution_document_id",
      "voided_at",
      "voided_by",
      "void_reason",
      "supersedes_id",
    ].every((key) => item[key] === null || typeof item[key] === "string")
  );
}
export type EntryItemOption = {
  id: string;
  title: string;
  record_code: string;
  is_active: boolean;
};
