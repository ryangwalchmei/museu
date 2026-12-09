import { withAdminReturn } from "lib/admin/navigation";
import LoanItemsPanel from "./loan-items-panel";
import type { LoanAction } from "lib/admin/loan-items";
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
import useLoanExhibitions from "hooks/use-loan-exhibitions";
import {
  loanDirectionLabels,
  loanStatusLabels,
  formatEntryDate,
  type LoanView,
} from "lib/admin/loans";
import styles from "styles/admin.module.css";

export default function LoanDetailsDialog({
  item,
  features,
  onClose,
  onAction,
  onRefresh,
}: {
  item: LoanView;
  features: string[];
  onClose: () => void;
  onAction: (action: LoanAction) => void;
  onRefresh: () => void;
}) {
  const router = useRouter();
  const [itemBusy, setItemBusy] = useState(false);
  const [editingItem, setEditingItem] = useState(false);
  const [document, setDocument] = useState<DocumentRecord | null>(null);
  const [opening, setOpening] = useState(false);
  const [documentError, setDocumentError] = useState("");
  const busy = opening || itemBusy;
  const openLock = useRef(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const options = useEntryOptions(
    features.includes("read:agents"),
    features.includes("read:documents"),
  );
  const exhibitions = useLoanExhibitions(features.includes("read:exhibitions"));
  const draft = item.status === "draft" && !item.voided_at;
  const agentName = (id: string | null) =>
    id
      ? (options.agents.find((agent) => agent.id === id)?.label ??
        "Agente vinculado (consulta indisponível)")
      : "Não informado";

  async function openReceipt(documentId: string) {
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
      titleId="loan-details-title"
      initialFocus={closeRef}
      busy={busy}
      onClose={onClose}
      className={styles.entryDialog}
    >
      <div className={styles.mediaPreviewHeading}>
        <div>
          <p className={styles.eyebrow}>EMPRÉSTIMO</p>
          <h2 id="loan-details-title">{item.loan_number}</h2>
        </div>
        <button
          ref={closeRef}
          type="button"
          className={styles.iconButton}
          aria-label="Fechar empréstimo"
          disabled={busy}
          onClick={onClose}
        >
          <AdminIcon name="close" />
        </button>
      </div>
      <div className={styles.documentDetails}>
        <div className={styles.entryActionBody}>
          <div className={styles.entryDetailsToolbar}>
            <p className={styles.entryStatus}>
              {loanStatusLabels[item.status]}
              {item.voided_at ? " · Invalidado" : ""}
            </p>
            <AuditHistoryLink
              entity="loans"
              id={item.id}
              allowed={features.includes("read:audit_events")}
            />
          </div>
          <p className={styles.entryText}>{item.purpose}</p>
          <p>{loanDirectionLabels[item.direction]}</p>
        </div>
        <LoanItemsPanel
          loan={item}
          features={features}
          busy={busy}
          onBusyChange={setItemBusy}
          onEditingChange={setEditingItem}
          onAction={onAction}
          onRefresh={onRefresh}
        />
        <details className={styles.loanDetailsSection}>
          <summary>Dados e documentos do empréstimo</summary>
          <dl>
            <dt>Direção</dt>
            <dd>{loanDirectionLabels[item.direction]}</dd>
            <dt>Finalidade</dt>
            <dd className={styles.entryText}>{item.purpose}</dd>
            <dt>
              {item.direction === "incoming"
                ? "Quem empresta ao museu"
                : "Quem recebe do museu"}
            </dt>
            <dd>{agentName(item.counterparty_agent_id)}</dd>
            <dt>Contato da outra parte</dt>
            <dd>{agentName(item.contact_agent_id)}</dd>
            <dt>Início previsto</dt>
            <dd>{formatEntryDate(item.starts_on, true)}</dd>
            <dt>Devolução prevista</dt>
            <dd>{formatEntryDate(item.due_on, true)}</dd>
            <dt>Exposição relacionada</dt>
            <dd>
              {item.exhibition_id
                ? (exhibitions.items.find(
                    (exhibition) => exhibition.id === item.exhibition_id,
                  )?.title ?? "Exposição vinculada (consulta indisponível)")
                : "Não informada"}
            </dd>
            <dt>Condições acordadas</dt>
            <dd className={styles.entryText}>
              {item.terms || "Não informadas"}
            </dd>
            <dt>Observações internas</dt>
            <dd className={styles.entryText}>
              {item.notes || "Não informadas"}
            </dd>
            <dt>Cadastrado em</dt>
            <dd>{formatEntryDate(item.created_at)}</dd>
            <dt>Atualizado em</dt>
            <dd>{formatEntryDate(item.updated_at)}</dd>
            {item.approved_at && (
              <>
                <dt>Aprovado em</dt>
                <dd>{formatEntryDate(item.approved_at)}</dd>
              </>
            )}
            {item.closed_at && (
              <>
                <dt>Encerrado em</dt>
                <dd>{formatEntryDate(item.closed_at)}</dd>
              </>
            )}
          </dl>
          {(
            [
              ["agreement_document_id", "Termo de empréstimo"],
              ["insurance_document_id", "Documento de seguro"],
            ] as const
          ).map(([field, label]) => (
            <section
              key={field}
              className={styles.entryReceipt}
              aria-label={label}
            >
              <h3>{label}</h3>
              <p>
                {item[field]
                  ? options.documents.find(
                      (document) => document.id === item[field],
                    )?.label || "Documento vinculado"
                  : "Nenhum documento vinculado."}
              </p>
              {item[field] &&
                (features.includes("read:documents") ? (
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    disabled={busy || editingItem}
                    onClick={() => void openReceipt(item[field]!)}
                  >
                    {opening ? "Abrindo…" : "Visualizar documento"}
                  </button>
                ) : (
                  <p>Você não tem permissão para consultar o documento.</p>
                ))}
              {!item[field] && draft && features.includes("update:loans") && (
                <p>
                  Use Editar rascunho para selecionar ou cadastrar o documento.
                </p>
              )}
            </section>
          ))}
          {documentError && (
            <p role="alert" className={styles.errorNotice}>
              {documentError}
            </p>
          )}
        </details>
        {item.cancelled_at && (
          <section className={styles.entryReceipt}>
            <h3>Cancelamento</h3>
            <p>{formatEntryDate(item.cancelled_at)}</p>
            <p>Justificativa: {item.cancellation_reason}</p>
          </section>
        )}
        {item.voided_at && (
          <section className={styles.entryReceipt}>
            <h3>Invalidação</h3>
            <p>Justificativa: {item.void_reason}</p>
          </section>
        )}
      </div>
      {draft && (
        <div className={styles.featuresDialogFooter}>
          {features.includes("update:loans") && (
            <Link
              className={styles.primaryButton}
              aria-disabled={busy || editingItem}
              onClick={(event) => {
                if (busy || editingItem) event.preventDefault();
              }}
              href={withAdminReturn(
                `/admin/emprestimos/${encodeURIComponent(item.id)}/editar`,
                router.asPath,
              )}
            >
              Editar rascunho
            </Link>
          )}
        </div>
      )}
    </AdminDialog>
  );
}
