import type { CollectionItemRecord } from "./types";

export const publicationLabels = { draft: "Rascunho", published: "Publicado" };
export const cataloguingLabels = {
  minimal: "Mínima",
  in_progress: "Em andamento",
  reviewed: "Revisada",
};
export const accessionLabels = {
  not_accessioned: "Não incorporada",
  accessioned: "Incorporada",
  deaccessioned: "Baixada",
};

export function isCollectionItemRecord(
  value: unknown,
): value is CollectionItemRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as CollectionItemRecord;

  return (
    typeof item.id === "string" &&
    typeof item.title === "string" &&
    typeof item.record_code === "string" &&
    typeof item.is_active === "boolean" &&
    typeof item.is_featured === "boolean" &&
    typeof item.created_at === "string" &&
    typeof item.updated_at === "string" &&
    (item.publication_status === "draft" ||
      item.publication_status === "published") &&
    Object.hasOwn(cataloguingLabels, item.cataloguing_status) &&
    Object.hasOwn(accessionLabels, item.accession_status)
  );
}
