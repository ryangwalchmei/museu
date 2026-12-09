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
  const headingRef = useRef<HTMLHeadingElement>(null);
  const entries = useAcquisitions(props.allowed, search, status, reason, page);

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
          Voltar à consulta anterior
        </Link>
      )}
      <div className={styles.pageHeading}>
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
      {opening && consultation && <p role="status">Abrindo aquisição…</p>}
      <section className={styles.panel} aria-label="Gerenciar aquisições">
        <div className={styles.panelHeading}>
          <div>
            <h2>Registros de aquisição</h2>
            <p>
              Consulte o registro para ver os detalhes e as ações disponíveis.
            </p>
          </div>
          <button
            className={styles.iconButton}
            aria-label="Atualizar aquisições"
            disabled={entries.loading}
            onClick={entries.reload}
          >
            <AdminIcon name="refresh" />
          </button>
        </div>
        <form
          className={styles.entryToolbar}
          onSubmit={(event) => {
            event.preventDefault();
            setSearch(query.trim());
            setPage(1);
          }}
        >
          <div className={styles.field}>
            <label htmlFor="entry-search">Número da aquisição</label>
            <input
              id="entry-search"
              type="search"
              maxLength={100}
              placeholder="Buscar por AQ-000001"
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
              {Object.entries(acquisitionStatusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="entry-filter-reason">Forma de aquisição</label>
            <select
              id="entry-filter-reason"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos</option>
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
        {entries.loading ? (
          <div className={styles.empty} role="status">
            Carregando aquisições…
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
            <h2>Nenhuma aquisição encontrada</h2>
            <p>
              {search || status || reason
                ? "Ajuste os filtros para encontrar outros registros."
                : "Comece registrando um rascunho com a forma de aquisição."}
            </p>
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
            <table className={styles.entryTable}>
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
                      <button
                        className={styles.editLink}
                        disabled={opening}
                        onClick={() => consult(item.id)}
                        aria-label={`Consultar aquisição ${item.acquisition_number}`}
                      >
                        {item.acquisition_number}
                      </button>
                      <small>
                        Criada em {formatEntryDate(item.created_at)}
                      </small>
                    </td>
                    <td>{acquisitionMethodLabels[item.method]}</td>
                    <td>
                      <span className={styles.entryStatus}>
                        {acquisitionStatusLabels[item.status]}
                      </span>
                    </td>
                    <td>
                      {item.acquisition_date
                        ? formatEntryDate(item.acquisition_date, true)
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
              <nav aria-label="Paginação de aquisições">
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
