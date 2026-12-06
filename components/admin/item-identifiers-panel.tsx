import AuditHistoryLink from "./audit-history-link";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import type { ItemIdentifier } from "models/core/item-identifier";
import useAgents from "hooks/use-agents";
import styles from "styles/admin.module.css";

type IdentifierRecord = Omit<
  ItemIdentifier,
  "created_at" | "updated_at" | "deleted_at"
> & {
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export default function ItemIdentifiersPanel({
  itemId,
  features,
  summary = false,
}: {
  itemId: string;
  features: string[];
  summary?: boolean;
}) {
  const router = useRouter();
  const canRead = features.includes("read:item_identifiers");
  const canCreate = !summary && features.includes("create:item_identifiers");
  const canUpdate = !summary && features.includes("update:item_identifiers");
  const canDelete = !summary && features.includes("delete:item_identifiers");
  const canReadAgents = features.includes("read:agents");
  const [records, setRecords] = useState<IdentifierRecord[]>([]);
  const [loading, setLoading] = useState(canRead);
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<IdentifierRecord | "new" | null>(null);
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
  const formRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const agents = useAgents(canReadAgents && (canRead || editing !== null));
  const current = editing && editing !== "new" ? editing : null;

  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();

    async function load() {
      try {
        await verifyAdminSession(
          AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
          "read:item_identifiers",
        );
        const response = await fetch(
          `/api/v1/item_identifiers?item_id=${encodeURIComponent(itemId)}`,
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
            (entry) =>
              entry &&
              typeof entry.id === "string" &&
              entry.item_id === itemId &&
              typeof entry.identifier_type === "string" &&
              typeof entry.value === "string",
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
          "Não foi possível carregar os identificadores. Tente novamente.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [canRead, itemId, version, router]);

  useEffect(() => {
    if (editing)
      formRef.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [editing]);

  useEffect(() => {
    if (!pendingFocus.current || loading) return;
    pendingFocus.current = false;
    const row = highlightedId
      ? listRef.current?.querySelector<HTMLElement>(
          `[data-identifier-id="${highlightedId}"]`,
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

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input: Record<string, unknown> = {
      item_id: itemId,
      identifier_type: String(form.get("identifier_type") || "").trim(),
      value: String(form.get("value") || "").trim(),
      notes: String(form.get("notes") || "").trim() || null,
    };
    // Preserve the issuer when the user cannot consult or change its selection.
    if (canReadAgents && !agents.loading && !agents.error) {
      input.issuer_agent_id = String(form.get("issuer_agent_id") || "") || null;
    }
    if (!input.identifier_type || !input.value) {
      setError("Preencha o tipo e o código ou número do identificador.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    await mutate(current ? "PATCH" : "POST", current?.id, input);
  }

  async function mutate(
    method: "POST" | "PATCH" | "DELETE",
    id?: string,
    input?: Record<string, unknown>,
  ) {
    if (lock.current || uncertain) return;
    if (method === "DELETE" && !deleteReason.trim()) {
      setError("Informe a justificativa da exclusão.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    lock.current = true;
    setBusy(true);

    setError("");
    setNotice("");
    let sent = false;

    try {
      const feature =
        method === "POST"
          ? "create:item_identifiers"
          : method === "PATCH"
            ? "update:item_identifiers"
            : "delete:item_identifiers";
      await verifyAdminSession(AbortSignal.timeout(15000), feature);
      sent = true;
      const response = await fetch(
        `/api/v1/item_identifiers${id ? "/" + encodeURIComponent(id) : ""}`,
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
      setNotice(
        method === "DELETE"
          ? "Identificador excluído."
          : "Identificador salvo.",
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
    }
  }

  if (!canRead && !features.includes("create:item_identifiers")) return null;

  return (
    <section
      className={styles.identifierPanel}
      aria-label="Identificadores do item"
      aria-busy={busy}
    >
      <div className={styles.panelHeading}>
        <div>
          <h2 ref={headingRef} tabIndex={-1}>
            Outros identificadores
          </h2>
          <p>
            Registre códigos antigos ou referências de outras instituições,
            quando houver.
          </p>
        </div>
        {summary && (
          <Link
            className={styles.secondaryButton}
            href={`/admin/pecas/${itemId}/identificadores`}
          >
            {features.some((feature) =>
              [
                "create:item_identifiers",
                "update:item_identifiers",
                "delete:item_identifiers",
              ].includes(feature),
            )
              ? "Gerenciar identificadores"
              : "Consultar identificadores"}
          </Link>
        )}
        {canCreate && !editing && (
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={busy || uncertain}
            onClick={() => {
              setEditing("new");
              setDeleting(null);
              setError("");
            }}
          >
            Adicionar identificador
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
        <form
          ref={formRef}
          onSubmit={save}
          key={current?.id ?? "new"}
          className={styles.identifierForm}
        >
          <h3>{current ? "Editar identificador" : "Novo identificador"}</h3>
          <fieldset
            disabled={busy || uncertain}
            className={styles.identifierFields}
          >
            <div className={styles.field}>
              <label htmlFor="identifier-type">Tipo *</label>
              <input
                id="identifier-type"
                name="identifier_type"
                required
                defaultValue={current?.identifier_type}
                placeholder="Ex.: Código antigo"
                aria-describedby="identifier-type-help"
              />
              <p id="identifier-type-help">
                Ex.: Código antigo ou número de inventário externo.
              </p>
            </div>
            <div className={styles.field}>
              <label htmlFor="identifier-value">Código ou número *</label>
              <input
                id="identifier-value"
                name="value"
                required
                defaultValue={current?.value}
              />
            </div>
            <div className={styles.field}>
              <label htmlFor="identifier-issuer">Emitido por (opcional)</label>
              <select
                id="identifier-issuer"
                name="issuer_agent_id"
                defaultValue={current?.issuer_agent_id ?? ""}
                disabled={!canReadAgents || agents.loading || !!agents.error}
              >
                <option value="">Não informado</option>
                {current?.issuer_agent_id &&
                  !agents.agents.some(
                    (agent) => agent.id === current.issuer_agent_id,
                  ) && (
                    <option value={current.issuer_agent_id}>
                      Agente vinculado · consulta indisponível
                    </option>
                  )}
                {agents.agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </select>
              {!canReadAgents && (
                <p>
                  Você não possui permissão para consultar agentes. O vínculo
                  existente será mantido.
                </p>
              )}
              {agents.loading && <p role="status">Carregando agentes…</p>}
              {agents.error && (
                <p role="alert">
                  {agents.error} O vínculo existente será mantido.
                </p>
              )}
            </div>
            <div className={styles.field}>
              <label htmlFor="identifier-notes">Observações (opcional)</label>
              <textarea
                id="identifier-notes"
                name="notes"
                rows={3}
                defaultValue={current?.notes ?? ""}
              />
            </div>
          </fieldset>
          <div className={styles.identifierActions}>
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={busy}
              onClick={cancelEditing}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={styles.primaryButton}
              disabled={busy || uncertain}
            >
              {busy ? "Salvando…" : "Salvar identificador"}
            </button>
          </div>
        </form>
      )}
      {!canRead ? (
        <p>A consulta dos identificadores exige permissão de leitura.</p>
      ) : loading ? (
        <p role="status">Carregando identificadores…</p>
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
          Nenhum identificador adicional. O código de registro do item continua
          sendo sua identificação principal.
        </p>
      ) : (
        <ul ref={listRef} className={styles.identifierList}>
          {records.map((record) => (
            <li
              key={record.id}
              data-identifier-id={record.id}
              tabIndex={-1}
              className={
                record.id === highlightedId
                  ? styles.identifierHighlighted
                  : undefined
              }
            >
              <div className={styles.identifierContent}>
                <strong>{record.identifier_type}</strong>
                <p>{record.value}</p>
                {record.issuer_agent_id && (
                  <p>
                    Emitido por:{" "}
                    {agents.agents.find(
                      (agent) => agent.id === record.issuer_agent_id,
                    )?.name ?? "Vinculado"}
                  </p>
                )}
                {!summary && record.notes && (
                  <p className={styles.identifierNotes}>{record.notes}</p>
                )}
              </div>
              <AuditHistoryLink
                entity="item_identifiers"
                id={record.id}
                allowed={features.includes("read:audit_events")}
              />
              {deleting === record.id ? (
                <div>
                  <p>
                    Excluir “{record.value}” ({record.identifier_type})? Ele
                    sairá da lista. O histórico será preservado, e este código
                    poderá ser cadastrado novamente.
                  </p>
                  <div className={styles.field}>
                    <label htmlFor="identifier-delete-reason">
                      Justificativa da exclusão *
                    </label>
                    <textarea
                      id="identifier-delete-reason"
                      value={deleteReason}
                      onChange={(event) => setDeleteReason(event.target.value)}
                      disabled={busy}
                      rows={3}
                      required
                    />
                  </div>
                  <div className={styles.identifierActions}>
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      disabled={busy}
                      onClick={cancelEditing}
                    >
                      Cancelar exclusão
                    </button>
                    <button
                      type="button"
                      className={styles.dangerButton}
                      disabled={busy || uncertain}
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
                      disabled={busy || uncertain || editing !== null}
                      aria-label={`Editar identificador ${record.value}`}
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
                      disabled={busy || uncertain || editing !== null}
                      aria-label={`Excluir identificador ${record.value}`}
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
