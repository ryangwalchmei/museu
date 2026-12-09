import type { ItemDocument } from "models/core/item-document";

export const relationshipLabels = {
  provenance: "Procedência",
  acquisition: "Aquisição",
  conservation: "Conservação",
  reference: "Referência",
  other: "Outro",
};
export type ItemDocumentRecord = Omit<
  ItemDocument,
  "created_at" | "updated_at" | "deleted_at"
> & {
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export function isItemDocument(value: unknown): value is ItemDocumentRecord {
  if (!value || typeof value !== "object") return false;
  const row = value as ItemDocumentRecord;
  return (
    [row.id, row.item_id, row.document_id].every(
      (id) => typeof id === "string",
    ) &&
    Object.hasOwn(relationshipLabels, row.relationship_type) &&
    (row.notes === null || typeof row.notes === "string")
  );
}
