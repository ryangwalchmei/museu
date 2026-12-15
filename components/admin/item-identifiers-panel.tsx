import AuditHistoryLink from "./audit-history-link";
import AdminIcon from "./icons";
import { formatCollectionDate } from "lib/admin/client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import type { ItemIdentifier } from "models/core/item-identifier";
import useAgents from "hooks/use-agents";
import styles from "styles/admin.module.css";
import ui from "styles/item-identifiers.module.css";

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
  const deleteRef = useRef<HTMLTextAreaElement>(null);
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

  useEffect(() => {
    if (deleting && !summary) deleteRef.current?.focus();
  }, [deleting, summary]);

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
      className={summary ? styles.identifierPanel : ui.panel}
      aria-label="Identificadores do item"
      aria-busy={busy}
    >
      <div className={summary ? styles.panelHeading : ui.panelHeading}>
        <div>
          <h2 ref={headingRef} tabIndex={-1}>
            {summary ? "Outros identificadores" : "Códigos e referências"}
          </h2>
          {summary ? (
            <p>
              Registre códigos antigos ou referências de outras instituições,
              quando houver.
            </p>
          ) : (
            <p role="status">
              {!canRead
                ? "Adicione referências conforme as permissões da sua conta."
                : loading
                  ? "Carregando referências…"
                  : loadError
                    ? "Consulta indisponível"
                    : `${records.length} ${records.length === 1 ? "identificador complementar cadastrado" : "identificadores complementares cadastrados"}`}
            </p>
          )}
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
        {!summary && (
          <div className={ui.headerActions}>
            {canRead && (
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={refresh}
                disabled={
                  loading ||
                  busy ||
                  editing !== null ||
                  deleting !== null ||
                  uncertain
                }
                aria-label="Atualizar identificadores"
              >
                <AdminIcon name="refresh" />
                Atualizar
              </button>
            )}
            {canCreate && !editing && (
              <button
                type="button"
                className={styles.primaryButton}
                disabled={busy || uncertain}
                onClick={() => {
                  setEditing("new");
                  setDeleting(null);
                  setError("");
                }}
              >
                <AdminIcon name="plus" />
                Adicionar identificador
              </button>
            )}
          </div>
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
          className={summary ? styles.identifierForm : ui.form}
        >
          <div className={ui.formHeading}>
            <span className={ui.itemIcon}>
              <AdminIcon name={current ? "edit" : "categories"} />
            </span>
            <div>
              <h3>{current ? "Editar identificador" : "Novo identificador"}</h3>
              <p>
                Informe o tipo de referência e o código. Os campos com * são
                obrigatórios.
              </p>
            </div>
          </div>
          <fieldset disabled={busy || uncertain} className={ui.fields}>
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
                  {current
                    ? "Você não possui permissão para consultar agentes. O vínculo existente será mantido."
                    : "Sua conta não pode consultar agentes. Você pode cadastrar a referência sem informar quem a emitiu."}
                </p>
              )}
              {agents.loading && <p role="status">Carregando agentes…</p>}
              {agents.error && (
                <p role="alert">
                  {agents.error} O vínculo existente será mantido.
                </p>
              )}
            </div>
            <div className={`${styles.field} ${ui.wide}`}>
              <label htmlFor="identifier-notes">Observações (opcional)</label>
              <textarea
                id="identifier-notes"
                name="notes"
                rows={3}
                defaultValue={current?.notes ?? ""}
              />
            </div>
          </fieldset>
          <div className={ui.formActions}>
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
        summary ? (
          <p>A consulta dos identificadores exige permissão de leitura.</p>
        ) : (
          <div className={ui.state}>
            <AdminIcon name="lock" />
            <p>A consulta dos identificadores exige permissão de leitura.</p>
          </div>
        )
      ) : loading ? (
        summary ? (
          <p role="status">Carregando identificadores…</p>
        ) : (
          <div className={ui.state} role="status">
            <span className={styles.spinner} />
            <p>Carregando identificadores…</p>
          </div>
        )
      ) : loadError ? (
        <div role="alert" className={summary ? undefined : ui.state}>
          {!summary && <AdminIcon name="info" />}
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
        summary ? (
          <p>
            Nenhum identificador adicional. O código de registro do item
            continua sendo sua identificação principal.
          </p>
        ) : (
          !editing && (
            <div className={ui.state}>
              <span className={ui.emptyIcon}>
                <AdminIcon name="categories" />
              </span>
              <h3>Nenhuma referência adicional</h3>
              <p>
                Se o item já teve outro código ou aparece em um inventário
                externo, registre essa referência aqui.
              </p>
              <small>
                O código principal já identifica o item. Adicione outras
                referências apenas quando houver.
              </small>
            </div>
          )
        )
      ) : (
        <ul
          ref={listRef}
          className={summary ? styles.identifierList : ui.list}
          aria-label="Identificadores cadastrados"
        >
          {records.map((record) => (
            <li
              key={record.id}
              data-identifier-id={record.id}
              tabIndex={-1}
              className={`${summary ? "" : ui.record} ${record.id === highlightedId ? styles.identifierHighlighted : ""}`}
            >
              <div className={summary ? styles.identifierContent : ui.content}>
                <strong className={summary ? undefined : ui.type}>
                  {record.identifier_type}
                </strong>
                <p className={summary ? undefined : ui.value}>{record.value}</p>
                {record.issuer_agent_id && (
                  <p>
                    Emitido por:{" "}
                    {agents.agents.find(
                      (agent) => agent.id === record.issuer_agent_id,
                    )?.name ?? "Vinculado"}
                  </p>
                )}
                {!summary && record.notes && (
                  <div className={ui.notes}>
                    <span>Observações</span>
                    <p className={styles.identifierNotes}>{record.notes}</p>
                  </div>
                )}
              </div>
              {!summary && (
                <p className={ui.date}>
                  Atualizado em{" "}
                  <time dateTime={record.updated_at}>
                    {formatCollectionDate(record.updated_at)}
                  </time>
                </p>
              )}
              <div className={summary ? undefined : ui.audit}>
                <AuditHistoryLink
                  entity="item_identifiers"
                  id={record.id}
                  allowed={features.includes("read:audit_events")}
                />
              </div>
              {deleting === record.id ? (
                <div className={ui.deletePanel}>
                  <h3>Excluir identificador</h3>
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
                      ref={deleteRef}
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
                <div
                  className={
                    summary ? styles.identifierActions : ui.recordActions
                  }
                >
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
                      <AdminIcon name="edit" />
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
                      <AdminIcon name="trash" />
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
