import Link from "next/link";
import { useRef } from "react";
import AdminDialog from "./admin-dialog";
import AdminIcon from "./icons";
import AuditHistoryLink from "./audit-history-link";
import useEntryOptions from "hooks/use-entry-options";
import {
  entryReasonLabels,
  entryStatusLabels,
  formatEntryDate,
  type EntryRecordView,
} from "lib/admin/entry-records";
import styles from "styles/admin.module.css";

export default function EntryRecordDetailsDialog({
  item,
  features,
  onClose,
  onAction,
}: {
  item: EntryRecordView;
  features: string[];
  onClose: () => void;
  onAction: (action: "receive" | "cancel") => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const options = useEntryOptions(
    features.includes("read:agents"),
    features.includes("read:documents"),
  );
  const draft = item.status === "draft" && !item.voided_at;
  const agentName = (id: string | null) =>
    id
      ? (options.agents.find((agent) => agent.id === id)?.label ??
        "Agente vinculado (consulta indisponível)")
      : "Não informado";

  return (
    <AdminDialog
      titleId="entry-details-title"
      initialFocus={closeRef}
      busy={false}
      onClose={onClose}
      className={styles.entryDialog}
    >
      <div className={styles.mediaPreviewHeading}>
        <div>
          <p className={styles.eyebrow}>REGISTRO DE ENTRADA</p>
          <h2 id="entry-details-title">{item.entry_number}</h2>
        </div>
        <button
          ref={closeRef}
          type="button"
          className={styles.iconButton}
          aria-label="Fechar entrada"
          onClick={onClose}
        >
          <AdminIcon name="close" />
        </button>
      </div>
      <div className={styles.documentDetails}>
        <div className={styles.entryDetailsToolbar}>
          <p className={styles.entryStatus}>
            {entryStatusLabels[item.status]}
            {item.voided_at ? " · Invalidada" : ""}
          </p>
          <AuditHistoryLink
            entity="entry_records"
            id={item.id}
            allowed={features.includes("read:audit_events")}
          />
        </div>
        <dl>
          <dt>Motivo da entrada</dt>
          <dd>{entryReasonLabels[item.entry_reason]}</dd>
          <dt>Quem entregou</dt>
          <dd>{agentName(item.depositor_agent_id)}</dd>
          <dt>Proprietário informado</dt>
          <dd>{agentName(item.owner_agent_id)}</dd>
          <dt>Recebimento</dt>
          <dd>
            {item.received_at
              ? formatEntryDate(item.received_at)
              : "Ainda não confirmado"}
          </dd>
          {item.received_by && (
            <>
              <dt>Usuário responsável pelo recebimento</dt>
              <dd>{item.received_by}</dd>
            </>
          )}
          <dt>Devolução prevista</dt>
          <dd>{formatEntryDate(item.expected_return_date, true)}</dd>
          <dt>Comprovante de entrada</dt>
          <dd>
            {item.receipt_document_id
              ? (options.documents.find(
                  (document) => document.id === item.receipt_document_id,
                )?.label ?? "Documento vinculado (consulta indisponível)")
              : "Não vinculado"}
          </dd>
          <dt>Condições de entrada</dt>
          <dd className={styles.entryText}>{item.terms || "Não informadas"}</dd>
          <dt>Observações</dt>
          <dd className={styles.entryText}>{item.notes || "Não informadas"}</dd>
          <dt>Cadastrada em</dt>
          <dd>{formatEntryDate(item.created_at)}</dd>
          <dt>Atualizada em</dt>
          <dd>{formatEntryDate(item.updated_at)}</dd>
          {item.cancelled_at && (
            <>
              <dt>Cancelada em</dt>
              <dd>{formatEntryDate(item.cancelled_at)}</dd>
              <dt>Justificativa do cancelamento</dt>
              <dd className={styles.entryText}>{item.cancellation_reason}</dd>
            </>
          )}
          {item.closed_at && (
            <>
              <dt>Encerrada em</dt>
              <dd>{formatEntryDate(item.closed_at)}</dd>
            </>
          )}
          {item.voided_at && (
            <>
              <dt>Invalidada em</dt>
              <dd>{formatEntryDate(item.voided_at)}</dd>
              <dt>Justificativa</dt>
              <dd className={styles.entryText}>{item.void_reason}</dd>
            </>
          )}
        </dl>
      </div>
      {draft && (
        <div className={styles.featuresDialogFooter}>
          {features.includes("cancel:entry_records") && (
            <button
              type="button"
              className={styles.dangerButton}
              onClick={() => onAction("cancel")}
            >
              Cancelar entrada
            </button>
          )}
          {features.includes("update:entry_records") && (
            <Link
              href={`/admin/entradas/${encodeURIComponent(item.id)}/editar`}
              className={styles.secondaryButton}
            >
              Editar rascunho
            </Link>
          )}
          {features.includes("receive:entry_records") && (
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => onAction("receive")}
            >
              Confirmar recebimento
            </button>
          )}
        </div>
      )}
    </AdminDialog>
  );
}
