import type { Loan } from "models/core/loan";
export { entryResponseError, formatEntryDate } from "./entry-records";

export type LoanView = {
  [K in keyof Loan]: Loan[K] extends Date
    ? string
    : Loan[K] extends Date | null
      ? string | null
      : Loan[K];
};

export const loanDirectionLabels = {
  incoming: "Recebido pelo museu",
  outgoing: "Cedido pelo museu",
};
export const loanStatusLabels = {
  draft: "Rascunho",
  approved: "Aprovado",
  active: "Em andamento",
  closed: "Encerrado",
  cancelled: "Cancelado",
};

export function isLoan(value: unknown): value is LoanView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    [
      "id",
      "loan_number",
      "purpose",
      "counterparty_agent_id",
      "created_at",
      "updated_at",
      "created_by",
      "updated_by",
    ].every((key) => typeof item[key] === "string") &&
    typeof item.direction === "string" &&
    Object.hasOwn(loanDirectionLabels, item.direction) &&
    typeof item.status === "string" &&
    Object.hasOwn(loanStatusLabels, item.status) &&
    [
      "contact_agent_id",
      "starts_on",
      "due_on",
      "agreement_document_id",
      "insurance_document_id",
      "exhibition_id",
      "terms",
      "notes",
      "closed_at",
      "approved_at",
      "approved_by",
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
