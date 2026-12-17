import ui from "styles/admin-list-refresh.module.css";
import useAdminListNavigation from "hooks/use-admin-list-navigation";
import { withAdminReturn, adminContextReturn } from "lib/admin/navigation";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import EntryRecordDetailsDialog from "components/admin/entry-record-details-dialog";
import EntryRecordActionDialog from "components/admin/entry-record-action-dialog";
import useEntryRecords from "hooks/use-entry-records";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  entryReasonLabels,
  entryStatusLabels,
  entryResponseError,
  isEntryRecord,
  formatEntryDate,
  type EntryRecordView,
} from "lib/admin/entry-records";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("read:entry_records");

type Selection = {
  item: EntryRecordView;
  mode: "view" | "receive" | "cancel" | "close";
};

export default function EntryRecordsPage(props: AdminPageProps) {
  const router = useRouter();
  const canCreate = props.viewer.features.includes("create:entry_records");
  const [loadedSelection, setSelection] = useState<Selection | null>(null);
  const selection =
    loadedSelection?.item.id === router.query.consulta ? loadedSelection : null;
  const navigation = useAdminListNavigation({
    busca: "",
    status: "",
    reason: "",
    pagina: 1,
  });
  const { busca: search, status, reason, pagina: page } = navigation.values;
  const [draftQuery, setDraftQuery] = useState({ search, text: search });
  const query = draftQuery.search === search ? draftQuery.text : search;
  const setQuery = (text: string) => setDraftQuery({ search, text });
  const setSearch = (value: string) => navigation.set("busca", value);
  const setStatus = (value: string) => navigation.set("status", value);
  const setReason = (value: string) => navigation.set("reason", value);
  const setPage = (value: number) => navigation.set("pagina", value);
  const [notice, setNotice] = useState(
    router.query.atualizado
      ? "Entrada atualizada com sucesso."
      : router.query.criada
        ? "Entrada cadastrada com sucesso."
        : "",
  );
  const [detailError, setDetailError] = useState("");
  const [opening, setOpening] = useState(false);
  const openSequence = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const entries = useEntryRecords(props.allowed, search, status, reason, page);

  function close() {
    const query = { ...router.query };
    delete query.consulta;
    void router.push({ pathname: router.pathname, query }, undefined, {
      shallow: true,
      scroll: false,
    });
    setSelection(null);
    entries.reload();
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function saved(item: EntryRecordView) {
    setNotice(
      `${item.entry_number}: ${entryStatusLabels[item.status].toLowerCase()}. Dados salvos com sucesso.`,
    );
    entries.reload();
    setSelection({ item, mode: "view" });
  }

  async function open(id: string) {
    const sequence = ++openSequence.current;
    setOpening(true);
    setDetailError("");
    try {
      const signal = AbortSignal.timeout(15000);
      await verifyAdminSession(signal, "read:entry_records");
      const response = await fetch(
        `/api/v1/entry_records/${encodeURIComponent(id)}`,
        { credentials: "same-origin", cache: "no-store", signal },
      );
      if (!response.ok) throw await entryResponseError(response);
      const item: unknown = await response.json();
      if (!isEntryRecord(item)) throw new Error();
      if (sequence === openSequence.current)
        setSelection({ item, mode: "view" });
    } catch (failure) {
      if (sequence !== openSequence.current) return;
      if (failure instanceof AdminRequestError && failure.status === 401)
        void router.replace("/auth/login");
      else
        setDetailError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível abrir a entrada. Tente novamente.",
        );
    } finally {
      if (sequence === openSequence.current) setOpening(false);
    }
  }

  function cancelOpen() {
    ++openSequence.current;
  }

  const loadRef = useRef(open);
  useEffect(() => {
    loadRef.current = open;
  });
  const consultation =
    typeof router.query.consulta === "string" ? router.query.consulta : "";
  useEffect(() => {
    if (!router.isReady || !props.allowed) return;
    if (consultation) void loadRef.current(consultation);
    return cancelOpen;
  }, [consultation, router.isReady, props.allowed]);

  function consult(id: string) {
    void router.push(
      { pathname: router.pathname, query: { ...router.query, consulta: id } },
      undefined,
      { shallow: true, scroll: false },
    );
  }

  return (
    <AdminLayout {...props} title="Entradas" section="entry_records">
      {router.query.retorno && (
        <Link
          className={styles.backLink}
          href={adminContextReturn(router.query.retorno, "/admin/entradas")}
        >
          Voltar à consulta anterior
        </Link>
      )}
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Entradas
          </h1>
          <p>
            Registre a chegada de materiais e as condições de recebimento, antes
            da incorporação ao acervo.
          </p>
        </div>
        {canCreate && (
          <Link
            href={withAdminReturn("/admin/entradas/nova", router.asPath)}
            className={styles.primaryButton}
          >
            <AdminIcon name="plus" />
            Registrar entrada
          </Link>
        )}
      </div>
      {selection?.mode === "view" && (
        <EntryRecordDetailsDialog
          key={selection.item.id}
          item={selection.item}
          features={props.viewer.features}
          onClose={close}
          onAction={(mode) => setSelection({ item: selection.item, mode })}
        />
      )}
      {(selection?.mode === "receive" ||
        selection?.mode === "cancel" ||
        selection?.mode === "close") && (
        <EntryRecordActionDialog
          item={selection.item}
          action={selection.mode}
          onClose={() => setSelection({ item: selection.item, mode: "view" })}
          onSaved={saved}
        />
      )}
      {notice && (
        <div className={styles.successNotice} role="status">
          <AdminIcon name="check" />
          <span>{notice}</span>
          <button
            className={styles.iconButton}
            aria-label="Fechar mensagem"
            onClick={() => setNotice("")}
          >
            <AdminIcon name="close" />
          </button>
        </div>
      )}
      {detailError && (
        <div className={styles.errorNotice} role="alert">
          {detailError}
          {consultation && (
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={opening}
              onClick={() => void open(consultation)}
            >
              Tentar abrir novamente
            </button>
          )}
        </div>
      )}
      {opening && consultation && <p role="status">Abrindo entrada…</p>}
      <section className={ui.panel} aria-label="Gerenciar entradas">
        <div className={styles.panelHeading}>
          <div>
            <h2>Registros de entrada</h2>
            <p>
              Consulte o registro para ver os detalhes e as ações disponíveis.
            </p>
          </div>
          <button
            className={styles.iconButton}
            aria-label="Atualizar entradas"
            disabled={entries.loading}
            onClick={entries.reload}
          >
            <AdminIcon name="refresh" />
          </button>
        </div>
        <form
          className={ui.toolbar}
          onSubmit={(event) => {
            event.preventDefault();
            setSearch(query.trim());
            setPage(1);
          }}
        >
          <div className={styles.field}>
            <label htmlFor="entry-search">Título ou número</label>
            <input
              id="entry-search"
              type="search"
              maxLength={100}
              placeholder="Buscar por título ou EN-000001"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="entry-status">Situação</label>
            <select
              id="entry-status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todas</option>
              {Object.entries(entryStatusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="entry-filter-reason">Motivo</label>
            <select
              id="entry-filter-reason"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              {Object.entries(entryReasonLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className={styles.secondaryButton}>
            <AdminIcon name="search" />
            Buscar
          </button>
        </form>
        {!entries.loading && !entries.error && (
          <div className={ui.summary}>
            <p role="status">
              <strong>{entries.items.length}</strong> entradas nesta página
            </p>
            {(search || status || reason) && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSearch("");
                  setStatus("");
                  setReason("");
                  setPage(1);
                  document.getElementById("entry-search")?.focus();
                }}
              >
                Limpar filtros
              </button>
            )}
          </div>
        )}
        {entries.loading ? (
          <div className={styles.empty} role="status">
            Carregando entradas…
          </div>
        ) : entries.error ? (
          <div className={styles.empty} role="alert">
            <p>{entries.error}</p>
            <button className={styles.secondaryButton} onClick={entries.reload}>
              Tentar novamente
            </button>
          </div>
        ) : !entries.items.length ? (
          <div className={styles.empty}>
            <AdminIcon name="documents" />
            <h2>Nenhuma entrada encontrada</h2>
            <p>
              {search || status || reason
                ? "Ajuste os filtros para encontrar outros registros."
                : "Comece registrando um rascunho com o motivo e as condições da entrada."}
            </p>
            {!search && !status && !reason && page === 1 && canCreate && (
              <Link
                href="/admin/entradas/nova"
                className={styles.primaryButton}
              >
                Cadastrar primeira entrada
              </Link>
            )}
            {(search || status || reason || page > 1) && (
              <button
                className={styles.secondaryButton}
                onClick={() => {
                  setQuery("");
                  setSearch("");
                  setStatus("");
                  setReason("");
                  setPage(1);
                }}
              >
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <div className={styles.tableWrapper}>
            <table className={ui.table}>
              <thead>
                <tr>
                  <th scope="col">Entrada</th>
                  <th scope="col">Motivo</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Recebimento</th>
                </tr>
              </thead>
              <tbody>
                {entries.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <button
                        className={styles.editLink}
                        disabled={opening}
                        onClick={() => consult(item.id)}
                        aria-label={`Consultar entrada ${item.entry_number}`}
                      >
                        {item.title || "Título pendente"}
                      </button>
                      <small>{item.entry_number}</small>
                      <small>
                        Criada em {formatEntryDate(item.created_at)}
                      </small>
                    </td>
                    <td data-label="Motivo">
                      {entryReasonLabels[item.entry_reason]}
                    </td>
                    <td data-label="Situação">
                      <span className={styles.entryStatus}>
                        {entryStatusLabels[item.status]}
                      </span>
                    </td>
                    <td data-label="Recebimento">
                      {item.received_at
                        ? formatEntryDate(item.received_at)
                        : "Ainda não confirmado"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!entries.loading &&
          !entries.error &&
          (entries.items.length > 0 || page > 1) && (
            <div className={styles.pagination}>
              <p aria-live="polite">
                Página {page} · {entries.items.length} registros
              </p>
              <nav aria-label="Paginação de entradas">
                <button
                  className={styles.iconButton}
                  aria-label="Página anterior"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  <AdminIcon name="back" />
                </button>
                <button
                  className={styles.iconButton}
                  aria-label="Próxima página"
                  disabled={!entries.hasNext}
                  onClick={() => setPage(page + 1)}
                >
                  <AdminIcon name="arrow" />
                </button>
              </nav>
            </div>
          )}
      </section>
    </AdminLayout>
  );
}
