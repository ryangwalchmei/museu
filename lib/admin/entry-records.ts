import { adminErrorMessage } from "./error-message";
import type { EntryRecord } from "models/core/entry-record";
import { AdminRequestError } from "./client";

export type EntryRecordView = {
  [K in keyof EntryRecord]: EntryRecord[K] extends Date
    ? string
    : EntryRecord[K] extends Date | null
      ? string | null
      : EntryRecord[K];
};

export const entryReasonLabels = {
  donation_offer: "Oferta de doação",
  purchase_offer: "Oferta de compra",
  loan: "Empréstimo",
  identification: "Identificação",
  temporary_custody: "Custódia temporária",
  other: "Outro motivo",
};

export const entryStatusLabels = {
  draft: "Rascunho",
  open: "Recebida / aberta",
  closed: "Encerrada",
  cancelled: "Cancelada",
};

export const entryStatusDescriptions = {
  draft:
    "O recebimento ainda não foi confirmado. O rascunho pode ser editado ou cancelado por usuários com permissão.",
  open: "O material foi recebido e a entrada permanece aberta. Receber não transfere a propriedade nem incorpora os itens ao acervo. O cancelamento comum não está disponível após o recebimento.",
  closed:
    "O procedimento de entrada foi encerrado. O registro e seus documentos permanecem disponíveis para consulta histórica.",
  cancelled:
    "O procedimento foi cancelado antes da confirmação do recebimento. O registro e a justificativa são preservados no histórico.",
};

export function isEntryRecord(value: unknown): value is EntryRecordView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    ["id", "entry_number", "created_at", "updated_at"].every(
      (key) => typeof item[key] === "string",
    ) &&
    (item.title === null || typeof item.title === "string") &&
    typeof item.status === "string" &&
    Object.hasOwn(entryStatusLabels, item.status) &&
    typeof item.entry_reason === "string" &&
    Object.hasOwn(entryReasonLabels, item.entry_reason) &&
    [
      "received_at",
      "received_by",
      "expected_return_date",
      "depositor_agent_id",
      "owner_agent_id",
      "receipt_document_id",
      "terms",
      "notes",
      "closed_at",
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

export async function entryResponseError(response: Response) {
  if (response.status === 401)
    return new AdminRequestError("Sua sessão expirou. Entre novamente.", 401);
  if (response.status === 403)
    return new AdminRequestError(
      "Você não tem permissão para realizar esta ação.",
      403,
    );
  if (response.status >= 500)
    return new Error("Não foi possível confirmar a operação.");
  const body = await response.json().catch(() => null);
  return new AdminRequestError(
    typeof body?.message === "string"
      ? adminErrorMessage(
          body.message,
          typeof body.action === "string" ? body.action : "",
        )
      : "Não foi possível concluir a operação.",
    response.status,
  );
}

export function formatEntryDate(value: string | null, dateOnly = false) {
  if (!value) return "Não informada";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    ...(dateOnly ? {} : { timeStyle: "short" as const }),
    timeZone: dateOnly ? "UTC" : "America/Fortaleza",
  }).format(new Date(dateOnly ? `${value}T12:00:00Z` : value));
}

export function receiptLocalValue() {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Fortaleza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
  return parts.replace(" ", "T");
}

export function entryReceiptTitle(title: string) {
  return `Documento de entrada - ${title.trim()}`;
}
