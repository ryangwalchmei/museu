import type { Acquisition } from "models/core/acquisition";
export { entryResponseError, formatEntryDate } from "./entry-records";

export type AcquisitionView = {
  [K in keyof Acquisition]: Acquisition[K] extends Date
    ? string
    : Acquisition[K] extends Date | null
      ? string | null
      : Acquisition[K];
};

export const acquisitionMethodLabels = {
  donation: "Doação",
  purchase: "Compra",
  transfer: "Transferência",
  exchange: "Permuta",
  other: "Outra forma",
};
export const acquisitionStatusLabels = {
  draft: "Rascunho",
  approved: "Aprovada",
  cancelled: "Cancelada",
};

export function isAcquisition(value: unknown): value is AcquisitionView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    [
      "id",
      "acquisition_number",
      "created_at",
      "updated_at",
      "created_by",
      "updated_by",
    ].every((key) => typeof item[key] === "string") &&
    typeof item.method === "string" &&
    Object.hasOwn(acquisitionMethodLabels, item.method) &&
    typeof item.status === "string" &&
    Object.hasOwn(acquisitionStatusLabels, item.status) &&
    [
      "source_agent_id",
      "acquisition_date",
      "date_description",
      "title_document_id",
      "approved_at",
      "approved_by",
      "total_amount",
      "currency",
      "restrictions",
      "notes",
      "voided_at",
      "voided_by",
      "void_reason",
      "supersedes_id",
      "cancelled_at",
      "cancelled_by",
      "cancellation_reason",
    ].every((key) => item[key] === null || typeof item[key] === "string")
  );
}

export function formatAcquisitionAmount(item: AcquisitionView) {
  if (item.total_amount === null) return "Não informado";
  const [integer, decimal = "00"] = item.total_amount.split(".");
  return `${item.currency} ${integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${decimal.padEnd(2, "0")}`;
}
