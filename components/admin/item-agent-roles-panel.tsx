import { documentResponseError, isDocumentRecord } from "lib/admin/documents";
import type { DocumentRecord } from "lib/admin/types";
import DocumentDetailsDialog from "./document-details-dialog";
import AuditHistoryLink from "./audit-history-link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  type ItemAgentRoleRecord,
  isItemAgentRole,
  roleLabels,
  attributionLabels,
  participationPeriod,
} from "lib/admin/item-agent-roles";
import ItemAgentRoleFields from "./item-agent-role-fields";
import useEntryOptions from "hooks/use-entry-options";
import useAgents from "hooks/use-agents";
import styles from "styles/admin.module.css";

export default function ItemAgentRolesPanel({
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
  const canRead = features.includes("read:item_agent_roles");
  const canCreate = features.includes("create:item_agent_roles");
  const canUpdate = features.includes("update:item_agent_roles");
  const canDelete = features.includes("delete:item_agent_roles");
  const canReadAgents = features.includes("read:agents");
  const [records, setRecords] = useState<ItemAgentRoleRecord[]>([]);
  const [loading, setLoading] = useState(canRead);
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<ItemAgentRoleRecord | "new" | null>(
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
  const agents = useAgents(canReadAgents && (canRead || editing !== null));
  const documents = useEntryOptions(
    false,
    (canRead || editing !== null) && features.includes("read:documents"),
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
          "read:item_agent_roles",
        );
        const response = await fetch(
          `/api/v1/item_agent_roles?item_id=${encodeURIComponent(itemId)}`,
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
            (entry) => isItemAgentRole(entry) && entry.item_id === itemId,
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
          "Não foi possível carregar as participações. Tente novamente.",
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
          `[data-participation-id="${highlightedId}"]`,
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
      setError("Informe a justificativa da exclusão.");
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
          ? "create:item_agent_roles"
          : method === "PATCH"
            ? "update:item_agent_roles"
            : "delete:item_agent_roles";
      await verifyAdminSession(AbortSignal.timeout(15000), feature);
      sent = true;
      const response = await fetch(
        `/api/v1/item_agent_roles${id ? "/" + encodeURIComponent(id) : ""}`,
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
      setHighlightedId(saved?.id ?? null);
      pendingFocus.current = true;
      refresh();
      if (canReadAgents) agents.reload();
      setNotice(
        method === "DELETE"
          ? "Participação excluída. O histórico foi preservado."
          : "Participação salva.",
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

  if (!canRead && !features.includes("create:item_agent_roles")) return null;

  return (
    <section
      className={styles.identifierPanel}
      aria-label="Participações e atribuições"
      aria-busy={busy}
    >
      <div className={styles.panelHeading}>
        <div>
          <h2 ref={headingRef} tabIndex={-1}>
            Participações e atribuições
          </h2>
          <p>
            Registre quem criou, produziu, possuiu ou utilizou este item e o
            grau de certeza dessa informação.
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
            Adicionar participação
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
        <ItemAgentRoleFields
          key={current?.id ?? "new"}
          current={current}
          features={features}
          agents={agents.agents}
          agentsReady={canReadAgents && !agents.loading && !agents.error}
          documents={documents.documents}
          documentsReady={
            features.includes("read:documents") && documents.documentsReady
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
      {agents.error && <p role="alert">{agents.error}</p>}
      {documents.error && <p role="alert">{documents.error}</p>}
      {!canRead ? (
        <p>Você não tem permissão para consultar as participações.</p>
      ) : loading ? (
        <p role="status">Carregando participações…</p>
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
          Nenhuma participação registrada.
          {canCreate &&
            " Adicione um agente para documentar sua relação com este item."}
        </p>
      ) : (
        <ul ref={listRef} className={styles.identifierList}>
          {records.map((record) => (
            <li
              key={record.id}
              data-participation-id={record.id}
              tabIndex={-1}
              className={
                record.id === highlightedId
                  ? styles.identifierHighlighted
                  : undefined
              }
            >
              <div className={styles.identifierContent}>
                <strong>
                  {agents.agents.find((agent) => agent.id === record.agent_id)
                    ?.name ?? "Agente vinculado (consulta indisponível)"}
                </strong>
                <p>
                  {roleLabels[record.role]} · Atribuição{" "}
                  {attributionLabels[
                    record.attribution_status
                  ].toLocaleLowerCase("pt-BR")}
                </p>
                <p>{participationPeriod(record)}</p>
                {record.date_description && (
                  <p className={styles.identifierNotes}>
                    {record.date_description}
                  </p>
                )}
                {record.source_document_id && (
                  <p>
                    Fonte:{" "}
                    {documents.documents.find(
                      (doc) => doc.id === record.source_document_id,
                    )?.label ?? "Documento vinculado (consulta indisponível)"}
                  </p>
                )}
                {record.source_document_id &&
                  features.includes("read:documents") && (
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      disabled={parentBusy || busy}
                      onClick={() =>
                        void openDocument(record.source_document_id!)
                      }
                    >
                      Consultar documento de fonte
                    </button>
                  )}
                {record.notes && (
                  <p className={styles.identifierNotes}>{record.notes}</p>
                )}
              </div>
              <AuditHistoryLink
                entity="item_agent_roles"
                id={record.id}
                allowed={features.includes("read:audit_events")}
              />
              {deleting === record.id ? (
                <div>
                  <p>
                    Excluir esta participação como{" "}
                    {roleLabels[record.role].toLocaleLowerCase("pt-BR")}? O
                    vínculo sairá da lista e o histórico será preservado.
                  </p>
                  <div className={styles.field}>
                    <label htmlFor="participation-delete-reason">
                      Justificativa da exclusão *
                    </label>
                    <textarea
                      id="participation-delete-reason"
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
                      Cancelar exclusão
                    </button>
                    <button
                      type="button"
                      className={styles.dangerButton}
                      disabled={parentBusy || busy || uncertain}
                      onClick={() => void mutate("DELETE", record.id)}
                    >
                      {busy ? "Excluindo…" : "Confirmar exclusão"}
                    </button>
                  </div>
                </div>
              ) : (
                <div className={styles.identifierActions}>
                  {canUpdate && (
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      disabled={
                        parentBusy || busy || uncertain || editing !== null
                      }
                      aria-label={`Editar participação ${roleLabels[record.role]}`}
                      onClick={() => {
                        setEditing(record);
                        setDeleting(null);
                        setError("");
                      }}
                    >
                      Editar
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      disabled={
                        parentBusy || busy || uncertain || editing !== null
                      }
                      aria-label={`Excluir participação ${roleLabels[record.role]}`}
                      onClick={() => {
                        setDeleteReason("");
                        setDeleting(record.id);
                        setError("");
                      }}
                    >
                      Excluir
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
