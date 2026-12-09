import AdminIcon from "./icons";
import { documentResponseError, isDocumentRecord } from "lib/admin/documents";
import type { DocumentRecord } from "lib/admin/types";
import DocumentDetailsDialog from "./document-details-dialog";
import AuditHistoryLink from "./audit-history-link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  type ItemDocumentRecord,
  isItemDocument,
  relationshipLabels,
} from "lib/admin/item-documents";
import ItemDocumentFields from "./item-document-fields";
import useDocuments from "hooks/use-documents";
import styles from "styles/admin.module.css";

export default function ItemDocumentsPanel({
  itemId,
  features,
  busy: parentBusy,
  onBusyChange,
}: {
  itemId: string;
  features: string[];
  busy: boolean;
  onBusyChange: (busy: boolean) => void;
}) {
  const router = useRouter();
  const canRead = features.includes("read:item_documents");
  const canCreate = features.includes("create:item_documents");
  const canUpdate = features.includes("update:item_documents");
  const canDelete = features.includes("delete:item_documents");
  const canReadDocuments = features.includes("read:documents");
  const [records, setRecords] = useState<ItemDocumentRecord[]>([]);
  const [loading, setLoading] = useState(canRead);
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<ItemDocumentRecord | "new" | null>(
    null,
  );
  const [deleteReason, setDeleteReason] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const pendingFocus = useRef(false);
  const listRef = useRef<HTMLUListElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const lock = useRef(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const documents = useDocuments(
    canReadDocuments && (canRead || editing !== null),
  );
  const [document, setDocument] = useState<DocumentRecord | null>(null);
  const [documentError, setDocumentError] = useState("");
  const openLock = useRef(false);
  const current = editing && editing !== "new" ? editing : null;

  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();

    async function load() {
      try {
        await verifyAdminSession(
          AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
          "read:item_documents",
        );
        const response = await fetch(
          `/api/v1/item_documents?item_id=${encodeURIComponent(itemId)}`,
          {
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(15000),
            ]),
            credentials: "same-origin",
            cache: "no-store",
          },
        );
        if (response.status === 401)
          throw new AdminRequestError("Sua sessão expirou.", 401);
        if (!response.ok) throw new Error();
        const data: unknown = await response.json();
        if (
          !Array.isArray(data) ||
          !data.every(
            (entry) => isItemDocument(entry) && entry.item_id === itemId,
          )
        )
          throw new Error();
        if (!controller.signal.aborted) setRecords(data);
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure instanceof AdminRequestError && failure.status === 401) {
          await router.replace("/auth/login");
          return;
        }
        setLoadError(
          "Não foi possível carregar as documentos vinculados. Tente novamente.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [canRead, itemId, version, router]);

  useEffect(() => {
    if (!pendingFocus.current || loading) return;
    pendingFocus.current = false;
    const row = highlightedId
      ? listRef.current?.querySelector<HTMLElement>(
          `[data-document-link-id="${highlightedId}"]`,
        )
      : null;
    (row ?? headingRef.current)?.focus();
  }, [loading, records, highlightedId]);

  function cancelEditing() {
    setEditing(null);
    setDeleting(null);
    setError("");
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function refresh() {
    setEditing(null);
    setDeleting(null);
    setError("");
    setUncertain(false);
    setLoadError("");
    setLoading(canRead);
    setVersion((value) => value + 1);
  }

  async function openDocument(id: string) {
    if (openLock.current || parentBusy || busy) return;
    openLock.current = true;
    onBusyChange(true);
    setDocumentError("");
    try {
      const signal = AbortSignal.timeout(15000);
      await verifyAdminSession(signal, "read:documents");
      const response = await fetch(
        `/api/v1/documents/${encodeURIComponent(id)}`,
        { credentials: "same-origin", cache: "no-store", signal },
      );
      if (!response.ok)
        throw await documentResponseError(
          response,
          "Não foi possível abrir o documento.",
        );
      const body: unknown = await response.json();
      if (!isDocumentRecord(body)) throw new Error();
      setDocument(body);
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401)
        void router.replace("/auth/login");
      else
        setDocumentError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível abrir o documento. Tente novamente.",
        );
    } finally {
      openLock.current = false;
      onBusyChange(false);
    }
  }

  async function mutate(
    method: "POST" | "PATCH" | "DELETE",
    id?: string,
    input?: Record<string, unknown>,
  ) {
    if (lock.current || uncertain || parentBusy) return;
    if (method === "DELETE" && !deleteReason.trim()) {
      setError("Informe a justificativa da remoção.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    lock.current = true;
    setBusy(true);
    onBusyChange(true);

    setError("");
    setNotice("");
    let sent = false;

    try {
      const feature =
        method === "POST"
          ? "create:item_documents"
          : method === "PATCH"
            ? "update:item_documents"
            : "delete:item_documents";
      await verifyAdminSession(AbortSignal.timeout(15000), feature);
      sent = true;
      const response = await fetch(
        `/api/v1/item_documents${id ? "/" + encodeURIComponent(id) : ""}`,
        {
          method,
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body:
            method === "DELETE"
              ? JSON.stringify({ reason: deleteReason.trim() })
              : input
                ? JSON.stringify(input)
                : undefined,
          signal: AbortSignal.timeout(20000),
        },
      );
      if (response.status === 401)
        throw new AdminRequestError("Sua sessão expirou.", 401);
      if (response.status >= 500) throw new Error();
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new AdminRequestError(
          body?.message || "Não foi possível concluir a operação.",
          response.status,
        );
      }
      const saved = method === "DELETE" ? null : await response.json();
      if (saved && (!isItemDocument(saved) || saved.item_id !== itemId))
        throw new Error();
      setHighlightedId(saved?.id ?? null);
      pendingFocus.current = true;
      refresh();
      if (canReadDocuments) documents.reload();
      setNotice(
        method === "DELETE"
          ? "Vínculo removido. O histórico foi preservado."
          : "Vínculo salvo.",
      );
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar a operação. Atualize a lista antes de tentar novamente.",
        );
      } else {
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível verificar seu acesso. Tente novamente.",
        );
      }
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  if (!canRead && !features.includes("create:item_documents")) return null;

  return (
    <section
      className={styles.identifierPanel}
      aria-label="Documentos do item"
      aria-busy={busy}
    >
      <div className={styles.panelHeading}>
        <div>
          <h2 ref={headingRef} tabIndex={-1}>
            Documentos do item
          </h2>
          <p>
            Vincule documentos de procedência, aquisição, conservação ou
            referência. As condições de acesso do documento são preservadas.
          </p>
        </div>
        {canCreate && !editing && (
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={parentBusy || busy || uncertain}
            onClick={() => {
              setEditing("new");
              setDeleting(null);
              setError("");
            }}
          >
            Vincular documento
          </button>
        )}
      </div>
      {notice && (
        <p role="status" className={styles.successNotice}>
          {notice}
        </p>
      )}
      {error && (
        <p
          ref={errorRef}
          tabIndex={-1}
          role="alert"
          className={styles.errorNotice}
        >
          {error}
        </p>
      )}
      {uncertain && (
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={refresh}
        >
          Atualizar lista
        </button>
      )}
      {editing && (
        <ItemDocumentFields
          key={current?.id ?? "new"}
          current={current}
          features={features}
          documents={documents.documents}
          documentsReady={
            canReadDocuments && !documents.loading && !documents.error
          }
          busy={busy || parentBusy}
          uncertain={uncertain}
          onCancel={cancelEditing}
          onSave={(input) =>
            void mutate(current ? "PATCH" : "POST", current?.id, {
              ...input,
              item_id: itemId,
            })
          }
        />
      )}
      {documentError && (
        <p role="alert" className={styles.errorNotice}>
          {documentError}
        </p>
      )}
      {document && (
        <DocumentDetailsDialog
          item={document}
          features={features}
          onClose={() => setDocument(null)}
        />
      )}

      {documents.error && (
        <div role="alert">
          <p>{documents.error}</p>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={busy || parentBusy || documents.loading}
            onClick={documents.reload}
          >
            Recarregar documentos
          </button>
        </div>
      )}
      {!canRead ? (
        <p>Você não tem permissão para consultar os documentos vinculados.</p>
      ) : loading ? (
        <p role="status">Carregando documentos vinculados…</p>
      ) : loadError ? (
        <div role="alert">
          <p>{loadError}</p>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={refresh}
          >
            Tentar novamente
          </button>
        </div>
      ) : records.length === 0 ? (
        <p>
          Nenhum documento vinculado.
          {canCreate && " Vincule um documento existente ou cadastre um novo."}
        </p>
      ) : (
        <ul
          ref={listRef}
          className={`${styles.identifierList} ${styles.itemMediaList}`}
        >
          {records.map((record) => (
            <li
              key={record.id}
              data-document-link-id={record.id}
              tabIndex={-1}
              className={
                record.id === highlightedId
                  ? styles.identifierHighlighted
                  : undefined
              }
            >
              <div
                className={`${styles.itemMediaThumbnail} ${styles.itemDocumentIcon}`}
                aria-hidden="true"
              >
                <AdminIcon name="documents" />
              </div>
              <div className={styles.identifierContent}>
                <strong>
                  {documents.documents.find(
                    (doc) => doc.id === record.document_id,
                  )?.title ?? "Documento vinculado (consulta indisponível)"}
                </strong>
                <p>
                  {
                    relationshipLabels[
                      record.relationship_type as keyof typeof relationshipLabels
                    ]
                  }
                </p>
                {record.notes && (
                  <p className={styles.identifierNotes}>{record.notes}</p>
                )}
              </div>
              {deleting === record.id ? (
                <div className={styles.itemMediaRemove}>
                  <p>
                    Remover este vínculo como{" "}
                    {relationshipLabels[
                      record.relationship_type as keyof typeof relationshipLabels
                    ].toLocaleLowerCase("pt-BR")}
                    ? O documento será preservado no cadastro. Vínculos
                    comprobatórios podem impedir a remoção.
                  </p>
                  <div className={styles.field}>
                    <label htmlFor="document-link-delete-reason">
                      Justificativa da remoção *
                    </label>
                    <textarea
                      id="document-link-delete-reason"
                      value={deleteReason}
                      onChange={(event) => setDeleteReason(event.target.value)}
                      disabled={parentBusy || busy}
                      rows={3}
                      required
                    />
                  </div>
                  <div className={styles.identifierActions}>
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      disabled={parentBusy || busy}
                      onClick={cancelEditing}
                    >
                      Cancelar remoção
                    </button>
                    <button
                      type="button"
                      className={styles.dangerButton}
                      disabled={parentBusy || busy || uncertain}
                      onClick={() => void mutate("DELETE", record.id)}
                    >
                      {busy ? "Removendo…" : "Confirmar remoção"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className={styles.itemMediaRowActions}>
                  {canReadDocuments && (
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      disabled={parentBusy || busy}
                      onClick={() => void openDocument(record.document_id)}
                    >
                      Consultar documento
                    </button>
                  )}

                  {canUpdate && (
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      disabled={
                        parentBusy || busy || uncertain || editing !== null
                      }
                      aria-label={`Editar vínculo ${relationshipLabels[record.relationship_type as keyof typeof relationshipLabels]}`}
                      onClick={() => {
                        setEditing(record);
                        setDeleting(null);
                        setError("");
                      }}
                    >
                      Editar
                    </button>
                  )}
                  <AuditHistoryLink
                    entity="item_documents"
                    id={record.id}
                    allowed={features.includes("read:audit_events")}
                  />
                  {canDelete && (
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      disabled={
                        parentBusy || busy || uncertain || editing !== null
                      }
                      aria-label={`Remover vínculo ${relationshipLabels[record.relationship_type as keyof typeof relationshipLabels]}`}
                      onClick={() => {
                        setDeleteReason("");
                        setDeleting(record.id);
                        setError("");
                      }}
                    >
                      Remover vínculo
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
