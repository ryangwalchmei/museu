import { withAdminReturn } from "lib/admin/navigation";
import EntryItemsPanel from "./entry-items-panel";
import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/router";
import DocumentDetailsDialog from "./document-details-dialog";
import type { DocumentRecord } from "lib/admin/types";
import { documentResponseError, isDocumentRecord } from "lib/admin/documents";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import AdminDialog from "./admin-dialog";
import AdminIcon from "./icons";
import AuditHistoryLink from "./audit-history-link";
import useEntryOptions from "hooks/use-entry-options";
import {
  entryReasonLabels,
  entryStatusLabels,
  entryStatusDescriptions,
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
  onAction: (action: "receive" | "cancel" | "close") => void;
}) {
  const router = useRouter();
  const [document, setDocument] = useState<DocumentRecord | null>(null);
  const [savingItems, setSavingItems] = useState(false);
  const [opening, setOpening] = useState(false);
  const [documentError, setDocumentError] = useState("");
  const openLock = useRef(false);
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

  async function openReceipt(documentId = item.receipt_document_id) {
    if (!documentId || openLock.current) return;
    openLock.current = true;
    setOpening(true);
    setDocumentError("");
    try {
      const signal = AbortSignal.timeout(15000);
      await verifyAdminSession(signal, "read:documents");
      const response = await fetch(
        `/api/v1/documents/${encodeURIComponent(documentId)}`,
        { credentials: "same-origin", cache: "no-store", signal },
      );
      if (!response.ok)
        throw await documentResponseError(
          response,
          "Não foi possível abrir o documento.",
        );
      const data: unknown = await response.json();
      if (!isDocumentRecord(data)) throw new Error("Resposta inválida.");
      setDocument(data);
    } catch (error) {
      if (error instanceof AdminRequestError && error.status === 401)
        void router.replace("/auth/login");
      else
        setDocumentError(
          error instanceof AdminRequestError
            ? error.message
            : "Não foi possível abrir o documento. Tente novamente.",
        );
    } finally {
      openLock.current = false;
      setOpening(false);
    }
  }

  if (document)
    return (
      <DocumentDetailsDialog
        item={document}
        features={features}
        onClose={() => setDocument(null)}
      />
    );

  return (
    <AdminDialog
      titleId="entry-details-title"
      initialFocus={closeRef}
      busy={opening || savingItems}
      onClose={onClose}
      className={styles.entryDialog}
    >
      <div className={styles.mediaPreviewHeading}>
        <div>
          <p className={styles.eyebrow}>REGISTRO DE ENTRADA</p>
          <h2 id="entry-details-title">{item.title || "Título pendente"}</h2>
          <p>{item.entry_number}</p>
        </div>
        <button
          ref={closeRef}
          type="button"
          className={styles.iconButton}
          aria-label="Fechar entrada"
          disabled={opening || savingItems}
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
        <p>
          {item.voided_at
            ? "Registro invalidado, mantido para consulta histórica. A invalidação corrige um registro incorreto; não representa cancelamento nem exclusão."
            : entryStatusDescriptions[item.status]}
        </p>
        {!item.title &&
          !item.voided_at &&
          features.includes("update:entry_records") && (
            <Link
              href={withAdminReturn(
                `/admin/entradas/${encodeURIComponent(item.id)}/editar`,
                router.asPath,
              )}
              className={styles.secondaryButton}
            >
              Preencher título
            </Link>
          )}
        {opening && <p role="status">Abrindo documento…</p>}
        {documentError && (
          <p role="alert" className={styles.fieldError}>
            {documentError}
          </p>
        )}
        <EntryItemsPanel
          entry={item}
          features={features}
          busy={opening || savingItems}
          onBusyChange={setSavingItems}
          onCloseEntry={() => onAction("close")}
          onOpenDocument={(id) => void openReceipt(id)}
        />
        <section
          className={styles.entryReceipt}
          aria-label="Comprovante de entrada"
        >
          <h3>Comprovante de entrada</h3>
          {item.receipt_document_id ? (
            <>
              <p>
                {options.documents.find(
                  (document) => document.id === item.receipt_document_id,
                )?.label ?? "Comprovante vinculado"}
              </p>
              {features.includes("read:documents") ? (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={opening || savingItems}
                  onClick={() => void openReceipt()}
                >
                  <AdminIcon name="documents" />
                  {opening ? "Abrindo documento…" : "Ver comprovante"}
                </button>
              ) : (
                <p>
                  Você não tem permissão para consultar o documento. Solicite
                  acesso à equipe responsável.
                </p>
              )}
            </>
          ) : (
            <>
              <p>
                Comprovante pendente. Nenhum documento foi vinculado a esta
                entrada.
              </p>
              {["draft", "open"].includes(item.status) &&
              !item.voided_at &&
              features.includes("update:entry_records") &&
              (features.includes("create:documents") ||
                features.includes("read:documents")) ? (
                <Link
                  href={withAdminReturn(
                    `/admin/entradas/${encodeURIComponent(item.id)}/comprovante`,
                    router.asPath,
                  )}
                  className={styles.secondaryButton}
                >
                  <AdminIcon name="upload" />
                  Adicionar comprovante
                </Link>
              ) : (
                <p>
                  {["draft", "open"].includes(item.status) && !item.voided_at
                    ? "Solicite à equipe com permissão de atualização que adicione o comprovante."
                    : "Esta entrada não permite adicionar um comprovante."}
                </p>
              )}
            </>
          )}
        </section>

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
      {draft && !savingItems && (
        <div className={styles.featuresDialogFooter}>
          {features.includes("cancel:entry_records") && (
            <button
              type="button"
              className={styles.dangerButton}
              disabled={savingItems || opening}
              onClick={() => onAction("cancel")}
            >
              Cancelar entrada
            </button>
          )}
          {features.includes("update:entry_records") && (
            <Link
              href={withAdminReturn(
                `/admin/entradas/${encodeURIComponent(item.id)}/editar`,
                router.asPath,
              )}
              className={styles.secondaryButton}
            >
              Editar rascunho
            </Link>
          )}
          {features.includes("receive:entry_records") && (
            <button
              type="button"
              className={styles.primaryButton}
              disabled={savingItems || opening}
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
