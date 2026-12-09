import { withAdminReturn } from "lib/admin/navigation";
import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/router";
import DocumentDetailsDialog from "./document-details-dialog";
import type { DocumentRecord } from "lib/admin/types";
import { documentResponseError, isDocumentRecord } from "lib/admin/documents";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import AcquisitionItemsPanel from "./acquisition-items-panel";
import AdminDialog from "./admin-dialog";
import AdminIcon from "./icons";
import AuditHistoryLink from "./audit-history-link";
import useEntryOptions from "hooks/use-entry-options";
import {
  acquisitionMethodLabels,
  acquisitionStatusLabels,
  formatAcquisitionAmount,
  formatEntryDate,
  type AcquisitionView,
} from "lib/admin/acquisitions";
import styles from "styles/admin.module.css";

export default function AcquisitionDetailsDialog({
  item,
  features,
  onClose,
  onCancel,
  onApprove,
}: {
  item: AcquisitionView;
  features: string[];
  onClose: () => void;
  onCancel: () => void;
  onApprove: () => void;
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

  async function openReceipt(documentId = item.title_document_id) {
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
      titleId="acquisition-details-title"
      initialFocus={closeRef}
      busy={opening || savingItems}
      onClose={onClose}
      className={styles.entryDialog}
    >
      <div className={styles.mediaPreviewHeading}>
        <div>
          <p className={styles.eyebrow}>AQUISIÇÃO</p>
          <h2 id="acquisition-details-title">{item.acquisition_number}</h2>
        </div>
        <button
          ref={closeRef}
          type="button"
          className={styles.iconButton}
          aria-label="Fechar aquisição"
          disabled={opening || savingItems}
          onClick={onClose}
        >
          <AdminIcon name="close" />
        </button>
      </div>
      <div className={styles.documentDetails}>
        <div className={styles.entryDetailsToolbar}>
          <p className={styles.entryStatus}>
            {acquisitionStatusLabels[item.status]}
            {item.voided_at ? " · Invalidada" : ""}
          </p>
          <AuditHistoryLink
            entity="acquisitions"
            id={item.id}
            allowed={features.includes("read:audit_events")}
          />
        </div>
        {draft && (
          <p>
            Vincule os itens e confira os dados antes de aprovar. Salvar o
            rascunho não incorpora os itens ao acervo.
          </p>
        )}
        <AcquisitionItemsPanel
          acquisition={item}
          features={features}
          busy={opening || savingItems}
          onBusyChange={setSavingItems}
          onApprove={onApprove}
        />
        <dl>
          <dt>Forma de aquisição</dt>
          <dd>{acquisitionMethodLabels[item.method]}</dd>
          <dt>Cedente ou vendedor</dt>
          <dd>{agentName(item.source_agent_id)}</dd>
          <dt>Data da aquisição</dt>
          <dd>
            {item.acquisition_date
              ? formatEntryDate(item.acquisition_date, true)
              : "Não informada"}
          </dd>
          <dt>Descrição da data</dt>
          <dd>{item.date_description || "Não informada"}</dd>
          <dt>Valor total</dt>
          <dd>{formatAcquisitionAmount(item)}</dd>
          <dt>Condições e restrições</dt>
          <dd className={styles.entryText}>
            {item.restrictions || "Não informadas"}
          </dd>
          <dt>Observações internas</dt>
          <dd className={styles.entryText}>{item.notes || "Não informadas"}</dd>
          {item.approved_at && (
            <>
              <dt>Aprovada em</dt>
              <dd>{formatEntryDate(item.approved_at)}</dd>
              <dt>Responsável pela aprovação</dt>
              <dd>{item.approved_by}</dd>
            </>
          )}
          <dt>Cadastrada em</dt>
          <dd>{formatEntryDate(item.created_at)}</dd>
          <dt>Atualizada em</dt>
          <dd>{formatEntryDate(item.updated_at)}</dd>
        </dl>
        <section className={styles.entryReceipt}>
          <h3>Documento de transferência de propriedade</h3>
          {item.title_document_id ? (
            <>
              <p>
                {options.documents.find(
                  (option) => option.id === item.title_document_id,
                )?.label || "Documento vinculado"}
              </p>
              {features.includes("read:documents") ? (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={opening || savingItems}
                  onClick={() => void openReceipt()}
                >
                  {opening ? "Abrindo…" : "Visualizar documento"}
                </button>
              ) : (
                <p>Você não tem permissão para consultar o documento.</p>
              )}
            </>
          ) : (
            <p>
              Nenhum documento vinculado.
              {draft
                ? " Use Editar rascunho para selecionar um documento cadastrado."
                : ""}
            </p>
          )}
          {documentError && (
            <p role="alert" className={styles.fieldError}>
              {documentError}
            </p>
          )}
        </section>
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
          {features.includes("cancel:acquisitions") && (
            <button
              className={styles.dangerButton}
              disabled={opening || savingItems}
              onClick={onCancel}
            >
              Cancelar aquisição
            </button>
          )}
          {features.includes("update:acquisitions") && (
            <Link
              className={styles.primaryButton}
              aria-disabled={opening || savingItems}
              onClick={(event) => {
                if (opening || savingItems) event.preventDefault();
              }}
              href={withAdminReturn(
                `/admin/aquisicoes/${encodeURIComponent(item.id)}/editar`,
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
