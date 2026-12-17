import useAdminListNavigation from "hooks/use-admin-list-navigation";
import { withAdminReturn, adminContextReturn } from "lib/admin/navigation";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import AcquisitionDetailsDialog from "components/admin/acquisition-details-dialog";
import AcquisitionApproveDialog from "components/admin/acquisition-approve-dialog";
import AcquisitionCancelDialog from "components/admin/acquisition-cancel-dialog";
import useAcquisitions from "hooks/use-acquisitions";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  acquisitionMethodLabels,
  acquisitionStatusLabels,
  entryResponseError,
  isAcquisition,
  formatEntryDate,
  type AcquisitionView,
} from "lib/admin/acquisitions";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";
import ui from "styles/acquisition-list.module.css";

export const getServerSideProps = requireAdmin("read:acquisitions");

type Selection = {
  item: AcquisitionView;
  mode: "view" | "cancel" | "approve";
};

export default function AcquisitionsPage(props: AdminPageProps) {
  const router = useRouter();
  const canCreate = props.viewer.features.includes("create:acquisitions");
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
    router.query.atualizada
      ? "Aquisição atualizada com sucesso."
      : router.query.criada
        ? "Aquisição cadastrada com sucesso."
        : "",
  );
  const [detailError, setDetailError] = useState("");
  const [opening, setOpening] = useState(false);
  const openSequence = useRef(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const entries = useAcquisitions(props.allowed, search, status, reason, page);

  const hasFilters = !!(search || status || reason);
  const canReset = hasFilters || !!query.trim() || page > 1;
  const statusFilters = [
    { value: "", label: "Todas" },
    { value: "draft", label: "Rascunhos" },
    { value: "approved", label: "Aprovadas" },
    { value: "cancelled", label: "Canceladas" },
  ];
  function clearFilters() {
    setQuery("");
    setSearch("");
    setStatus("");
    setReason("");
    setPage(1);
    searchRef.current?.focus();
  }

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

  function saved(item: AcquisitionView) {
    setNotice(
      `${item.acquisition_number}: ${acquisitionStatusLabels[item.status].toLowerCase()}. Dados salvos com sucesso.`,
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
      await verifyAdminSession(signal, "read:acquisitions");
      const response = await fetch(
        `/api/v1/acquisitions/${encodeURIComponent(id)}`,
        { credentials: "same-origin", cache: "no-store", signal },
      );
      if (!response.ok) throw await entryResponseError(response);
      const item: unknown = await response.json();
      if (!isAcquisition(item)) throw new Error();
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
            : "Não foi possível abrir a aquisição. Tente novamente.",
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
    <AdminLayout {...props} title="Aquisições" section="acquisitions">
      {router.query.retorno && (
        <Link
          className={styles.backLink}
          href={adminContextReturn(router.query.retorno, "/admin/aquisicoes")}
        >
          <AdminIcon name="back" />
          Voltar à consulta anterior
        </Link>
      )}
      <div className={`${styles.pageHeading} ${ui.heading}`}>
        <div>
          <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Aquisições
          </h1>
          <p>
            Registre doações, compras e outras formas de obtenção dos itens pelo
            museu.
          </p>
        </div>
        {canCreate && (
          <Link
            href={withAdminReturn("/admin/aquisicoes/nova", router.asPath)}
            className={styles.primaryButton}
          >
            <AdminIcon name="plus" />
            Registrar aquisição
          </Link>
        )}
      </div>
      {selection?.mode === "view" && (
        <AcquisitionDetailsDialog
          key={selection.item.id}
          item={selection.item}
          features={props.viewer.features}
          onClose={close}
          onApprove={() =>
            setSelection({ item: selection.item, mode: "approve" })
          }
          onCancel={() =>
            setSelection({ item: selection.item, mode: "cancel" })
          }
        />
      )}
      {selection?.mode === "approve" && (
        <AcquisitionApproveDialog
          item={selection.item}
          onClose={() => setSelection({ item: selection.item, mode: "view" })}
          onSaved={saved}
        />
      )}
      {selection?.mode === "cancel" && (
        <AcquisitionCancelDialog
          item={selection.item}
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
      {opening && consultation && (
        <p className={ui.opening} role="status">
          <span className={styles.spinner} />
          Abrindo aquisição…
        </p>
      )}
      <section
        className={`${styles.panel} ${ui.panel}`}
        aria-label="Gerenciar aquisições"
      >
        <div className={ui.panelHeading}>
          <div>
            <h2>Registros de aquisição</h2>
            <p>
              Encontre uma aquisição para consultar os detalhes e acompanhar sua
              situação.
            </p>
          </div>
          <button
            type="button"
            className={styles.secondaryButton}
            aria-label="Atualizar aquisições"
            disabled={entries.loading}
            onClick={entries.reload}
          >
            <AdminIcon name="refresh" />
            Atualizar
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
          <div className={ui.searchField}>
            <label htmlFor="entry-search">Número da aquisição</label>
            <div className={ui.search}>
              <AdminIcon name="search" />
              <input
                ref={searchRef}
                id="entry-search"
                type="search"
                maxLength={100}
                placeholder="Ex.: AQ-000001"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
          </div>
          <div className={ui.selectField}>
            <label htmlFor="entry-filter-reason">Forma de aquisição</label>
            <select
              id="entry-filter-reason"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todas as formas</option>
              {Object.entries(acquisitionMethodLabels).map(([value, label]) => (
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
        <div className={ui.filterRow}>
          <div
            className={ui.filters}
            role="group"
            aria-label="Filtrar por situação"
          >
            {statusFilters.map((option) => (
              <button
                key={option.value}
                type="button"
                aria-pressed={status === option.value}
                aria-controls="acquisition-results"
                onClick={() => {
                  setStatus(option.value);
                  setPage(1);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
          {canReset && (
            <button
              type="button"
              className={ui.clearFilters}
              onClick={clearFilters}
            >
              <AdminIcon name="close" />
              Limpar filtros
            </button>
          )}
        </div>
        <div className={ui.resultsSummary}>
          <p role="status">
            {entries.loading ? (
              "Carregando aquisições…"
            ) : entries.error ? (
              "Consulta indisponível"
            ) : (
              <>
                <strong>{entries.items.length}</strong>{" "}
                {entries.items.length === 1
                  ? "aquisição nesta página"
                  : "aquisições nesta página"}
                {hasFilters ? " com os filtros aplicados" : ""}
              </>
            )}
          </p>
          {!entries.loading && !entries.error && entries.items.length > 0 && (
            <span>Página {page}</span>
          )}
        </div>
        <div id="acquisition-results" aria-busy={entries.loading}>
          {entries.loading ? (
            <div className={styles.loading} role="status">
              <span className={styles.spinner} />
              Carregando aquisições…
            </div>
          ) : entries.error ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon}>
                <AdminIcon name="info" />
              </span>
              <h2>Não foi possível carregar</h2>
              <p role="alert">{entries.error}</p>
              <button
                type="button"
                className={styles.secondaryButton}
                onClick={entries.reload}
              >
                <AdminIcon name="refresh" />
                Tentar novamente
              </button>
            </div>
          ) : !entries.items.length ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon}>
                <AdminIcon
                  name={hasFilters || page > 1 ? "search" : "documents"}
                />
              </span>
              <h2>
                {hasFilters || page > 1
                  ? "Nenhuma aquisição encontrada"
                  : "Nenhuma aquisição cadastrada"}
              </h2>
              <p>
                {hasFilters || page > 1
                  ? "Ajuste os filtros ou volte à primeira página para consultar outros registros."
                  : canCreate
                    ? "Comece com um rascunho e informe como os itens chegaram ao museu."
                    : "Os registros de aquisição aparecerão aqui para consulta."}
              </p>
              {!hasFilters && page === 1 && canCreate && (
                <Link
                  href={withAdminReturn(
                    "/admin/aquisicoes/nova",
                    router.asPath,
                  )}
                  className={styles.primaryButton}
                >
                  <AdminIcon name="plus" />
                  Registrar primeira aquisição
                </Link>
              )}
            </div>
          ) : (
            <table className={ui.table}>
              <caption className={styles.srOnly}>
                Registros de aquisição do museu
              </caption>
              <thead>
                <tr>
                  <th scope="col">Aquisição</th>
                  <th scope="col">Forma de aquisição</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Data da aquisição</th>
                </tr>
              </thead>
              <tbody>
                {entries.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className={ui.identity}>
                        <span className={ui.recordIcon}>
                          <AdminIcon name="documents" />
                        </span>
                        <div>
                          <button
                            type="button"
                            className={ui.recordLink}
                            disabled={opening}
                            onClick={() => consult(item.id)}
                            aria-label={`Consultar aquisição ${item.acquisition_number}`}
                            aria-haspopup="dialog"
                          >
                            {item.acquisition_number}
                            <AdminIcon name="arrow" />
                          </button>
                          <small>
                            Criada em{" "}
                            <time dateTime={item.created_at}>
                              {formatEntryDate(item.created_at)}
                            </time>
                          </small>
                        </div>
                      </div>
                    </td>
                    <td data-label="Forma de aquisição">
                      {acquisitionMethodLabels[item.method]}
                    </td>
                    <td data-label="Situação">
                      <span
                        className={ui.badge}
                        data-status={
                          item.voided_at ? "invalidated" : item.status
                        }
                      >
                        <span aria-hidden="true" />
                        {item.voided_at
                          ? "Invalidada"
                          : acquisitionStatusLabels[item.status]}
                      </span>
                    </td>
                    <td data-label="Data da aquisição">
                      {item.acquisition_date ? (
                        <time dateTime={item.acquisition_date}>
                          {formatEntryDate(item.acquisition_date, true)}
                        </time>
                      ) : (
                        <span className={ui.missingDate}>Não informada</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {!entries.loading &&
          !entries.error &&
          (entries.items.length > 0 || page > 1) && (
            <div className={`${styles.pagination} ${ui.pagination}`}>
              <p aria-live="polite">
                {entries.hasNext
                  ? "Há mais aquisições na próxima página."
                  : "Você chegou ao fim dos resultados."}
              </p>
              <nav aria-label="Paginação de aquisições">
                <button
                  className={styles.iconButton}
                  aria-label="Página anterior"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  <AdminIcon name="back" />
                </button>
                <span>Página {page}</span>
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
