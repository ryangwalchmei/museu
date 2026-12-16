import ui from "styles/admin-list-refresh.module.css";
import useAdminListNavigation from "hooks/use-admin-list-navigation";
import { withAdminReturn, adminContextReturn } from "lib/admin/navigation";
import type { LoanAction } from "lib/admin/loan-items";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import LoanDetailsDialog from "components/admin/loan-details-dialog";
import LoanHelp from "components/admin/loan-help";
import LoanActionDialog from "components/admin/loan-action-dialog";
import useLoans from "hooks/use-loans";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  loanDirectionLabels,
  loanStatusLabels,
  entryResponseError,
  isLoan,
  formatEntryDate,
  type LoanView,
} from "lib/admin/loans";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("read:loans");

type Selection = {
  item: LoanView;
  mode: "view" | LoanAction;
};

export default function LoansPage(props: AdminPageProps) {
  const router = useRouter();
  const canCreate = props.viewer.features.includes("create:loans");
  const [loadedSelection, setSelection] = useState<Selection | null>(null);
  const selection =
    loadedSelection?.item.id === router.query.consulta ? loadedSelection : null;
  const navigation = useAdminListNavigation({
    busca: "",
    status: "",
    type: "",
    pagina: 1,
  });
  const { busca: search, status, type, pagina: page } = navigation.values;
  const [draftQuery, setDraftQuery] = useState({ search, text: search });
  const query = draftQuery.search === search ? draftQuery.text : search;
  const setQuery = (text: string) => setDraftQuery({ search, text });
  const setSearch = (value: string) => navigation.set("busca", value);
  const setStatus = (value: string) => navigation.set("status", value);
  const setType = (value: string) => navigation.set("type", value);
  const setPage = (value: number) => navigation.set("pagina", value);
  const [notice, setNotice] = useState(
    router.query.atualizado
      ? "Empréstimo atualizado com sucesso."
      : router.query.criado
        ? "Empréstimo cadastrado com sucesso."
        : "",
  );
  const [detailError, setDetailError] = useState("");
  const [opening, setOpening] = useState(false);
  const openSequence = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const entries = useLoans(props.allowed, search, status, type, page);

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

  function saved(item: LoanView) {
    setNotice(
      `${item.loan_number}: ${loanStatusLabels[item.status].toLowerCase()}. Dados salvos com sucesso.`,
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
      await verifyAdminSession(signal, "read:loans");
      const response = await fetch(`/api/v1/loans/${encodeURIComponent(id)}`, {
        credentials: "same-origin",
        cache: "no-store",
        signal,
      });
      if (!response.ok) throw await entryResponseError(response);
      const item: unknown = await response.json();
      if (!isLoan(item)) throw new Error();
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
            : "Não foi possível abrir o empréstimo. Tente novamente.",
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
    <AdminLayout {...props} title="Empréstimos" section="loans">
      {router.query.retorno && (
        <Link
          className={styles.backLink}
          href={adminContextReturn(router.query.retorno, "/admin/emprestimos")}
        >
          Voltar à consulta anterior
        </Link>
      )}
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Empréstimos
          </h1>
          <p>
            Organize empréstimos recebidos e cedidos, os responsáveis e as
            condições acordadas.
          </p>
        </div>
        {canCreate && (
          <Link
            href={withAdminReturn("/admin/emprestimos/novo", router.asPath)}
            className={styles.primaryButton}
          >
            <AdminIcon name="plus" />
            Cadastrar empréstimo
          </Link>
        )}
      </div>
      {selection?.mode === "view" && (
        <LoanDetailsDialog
          key={selection.item.id}
          item={selection.item}
          features={props.viewer.features}
          onClose={close}
          onAction={(action) =>
            setSelection({ item: selection.item, mode: action })
          }
          onRefresh={() => void open(selection.item.id)}
        />
      )}
      {selection && selection.mode !== "view" && (
        <LoanActionDialog
          key={selection.mode}
          item={selection.item}
          action={selection.mode}
          onClose={() => void open(selection.item.id)}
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
      {opening && consultation && <p role="status">Abrindo empréstimo…</p>}
      <LoanHelp />
      <section className={ui.panel} aria-label="Gerenciar empréstimos">
        <div className={styles.panelHeading}>
          <div>
            <h2>Registros de empréstimo</h2>
            <p>
              Consulte o registro para ver os detalhes e as ações disponíveis.
            </p>
          </div>
          <button
            className={styles.iconButton}
            aria-label="Atualizar empréstimos"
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
            <label htmlFor="entry-search">Finalidade ou número</label>
            <input
              id="entry-search"
              type="search"
              maxLength={100}
              placeholder="Buscar por finalidade ou EM-000001"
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
              {Object.entries(loanStatusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="entry-filter-type">Direção</label>
            <select
              id="entry-filter-type"
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              {Object.entries(loanDirectionLabels).map(([value, label]) => (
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
              <strong>{entries.items.length}</strong> empréstimos nesta página
            </p>
            {(search || status || type) && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSearch("");
                  setStatus("");
                  setType("");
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
            Carregando empréstimos…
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
            <h2>Nenhum empréstimo encontrado</h2>
            <p>
              {search || status || type
                ? "Ajuste os filtros para encontrar outros registros."
                : "Comece informando a finalidade e com quem o empréstimo será realizado."}
            </p>
            {!search && !status && !type && page === 1 && canCreate && (
              <Link
                href="/admin/emprestimos/novo"
                className={styles.primaryButton}
              >
                Cadastrar primeiro empréstimo
              </Link>
            )}
            {(search || status || type || page > 1) && (
              <button
                className={styles.secondaryButton}
                onClick={() => {
                  setQuery("");
                  setSearch("");
                  setStatus("");
                  setType("");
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
                  <th scope="col">Empréstimo</th>
                  <th scope="col">Direção</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Devolução prevista</th>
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
                        aria-label={`Consultar empréstimo ${item.loan_number}`}
                      >
                        <span className={styles.loanPurpose}>
                          {item.purpose}
                        </span>
                      </button>
                      <small>{item.loan_number}</small>
                    </td>
                    <td data-label="Direção">
                      {loanDirectionLabels[item.direction]}
                    </td>
                    <td data-label="Situação">
                      <span className={styles.entryStatus}>
                        {loanStatusLabels[item.status]}
                        {item.voided_at ? " · Invalidado" : ""}
                      </span>
                    </td>
                    <td data-label="Devolução prevista">
                      {item.due_on
                        ? formatEntryDate(item.due_on, true)
                        : "Não informada"}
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
              <nav aria-label="Paginação de empréstimos">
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
