import type { LoanItem } from "models/core/loan-item";
import type { LoanView } from "./loans";

export type LoanItemView = {
  [K in keyof LoanItem]: LoanItem[K] extends Date
    ? string
    : LoanItem[K] extends Date | null
      ? string | null
      : LoanItem[K];
};

export type LoanItemAction =
  "create" | "update" | "void" | "cancel" | "dispatch" | "receive" | "return";
export type LoanAction = "approve" | "activate" | "close" | "cancel";

export const loanActionLabels = {
  approve: "Aprovar empréstimo",
  activate: "Ativar empréstimo",
  close: "Encerrar empréstimo",
  cancel: "Cancelar empréstimo",
};

export const loanItemActionLabels = {
  create: "Vincular item",
  update: "Salvar vínculo",
  void: "Invalidar vínculo",
  cancel: "Cancelar participação",
  dispatch: "Registrar expedição",
  receive: "Confirmar recebimento",
  return: "Registrar devolução",
};

export const loanItemStatusLabels = {
  planned: "Planejado",
  dispatched: "Expedido",
  received: "Recebido pelo tomador",
  returned: "Devolvido ao cedente",
  cancelled: "Cancelado",
};

export interface LoanItemOption {
  id: string;
  title: string;
  record_code: string;
  is_active: boolean;
}

export function isLoanItem(value: unknown): value is LoanItemView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    [
      "id",
      "loan_id",
      "item_id",
      "created_at",
      "updated_at",
      "created_by",
      "updated_by",
    ].every((key) => typeof item[key] === "string") &&
    typeof item.status === "string" &&
    Object.hasOwn(loanItemStatusLabels, item.status) &&
    [
      "agreed_value",
      "currency",
      "special_conditions",
      "dispatched_at",
      "received_at",
      "returned_at",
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

export function availableLoanItemActions(
  loan: LoanView,
  item: LoanItemView,
  features: string[],
): LoanItemAction[] {
  if (loan.voided_at || item.voided_at) return [];
  const actions: LoanItemAction[] = [];
  if (item.status === "planned") {
    if (loan.status === "draft") actions.push("update", "void");
    if (["draft", "approved", "active"].includes(loan.status))
      actions.push("cancel");
    if (loan.status === "active") actions.push("dispatch");
  }
  if (loan.status === "active" && item.status === "dispatched")
    actions.push("receive");
  if (loan.status === "active" && item.status === "received")
    actions.push("return");
  return actions.filter((action) => features.includes(`${action}:loan_items`));
}

export function loanReadiness(loan: LoanView, items: LoanItemView[]) {
  const valid = items.filter((item) => !item.voided_at);
  return {
    hasItems: valid.some((item) => item.status !== "cancelled"),
    hasDates: !!loan.starts_on && !!loan.due_on,
    hasAgreement: !!loan.agreement_document_id,
    hasInsurance: !!loan.insurance_document_id,
    canClose:
      valid.length > 0 &&
      valid.every((item) => ["returned", "cancelled"].includes(item.status)),
    canCancel:
      ["draft", "approved", "active"].includes(loan.status) &&
      !loan.voided_at &&
      !items.some((item) => item.dispatched_at),
  };
}

export function formatLoanValue(value: string | null, currency: string | null) {
  if (!value || !currency) return "Não informado";
  // Keep the decimal string intact, including values beyond Number's safe precision.
  const [integer, fraction = "00"] = value.split(".");
  return `${currency} ${integer.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${fraction.padEnd(2, "0")}`;
}
