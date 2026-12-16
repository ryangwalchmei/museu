import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import ExhibitionDetailsDialog from "components/admin/exhibition-details-dialog";
import ExhibitionHelp from "components/admin/exhibition-help";
import ExhibitionActionDialog from "components/admin/exhibition-action-dialog";
import useExhibitions from "hooks/use-exhibitions";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  exhibitionTypeLabels,
  exhibitionStatusLabels,
  entryResponseError,
  isExhibition,
  formatEntryDate,
  type ExhibitionView,
} from "lib/admin/exhibitions";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";
import ui from "styles/admin-list-refresh.module.css";

export const getServerSideProps = requireAdmin("read:exhibitions");

type Selection = {
  item: ExhibitionView;
  mode: "view" | "cancel" | "schedule" | "delete";
};

export default function ExhibitionsPage(props: AdminPageProps) {
  const router = useRouter();
  const canCreate = props.viewer.features.includes("create:exhibitions");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [notice, setNotice] = useState(
    router.query.atualizada
      ? "Exposição atualizada com sucesso."
      : router.query.criada
        ? "Exposição cadastrada com sucesso."
        : "",
  );
  const [detailError, setDetailError] = useState("");
  const [opening, setOpening] = useState(false);
  const openLock = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const entries = useExhibitions(props.allowed, search, status, type, page);

  function close() {
    setSelection(null);
    entries.reload();
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function saved(item: ExhibitionView) {
    setNotice(
      `${item.code}: ${exhibitionStatusLabels[item.status].toLowerCase()}. Dados salvos com sucesso.`,
    );
    entries.reload();
    setSelection({ item, mode: "view" });
  }

  async function open(id: string) {
    if (openLock.current) return;
    openLock.current = true;
    setOpening(true);
    setDetailError("");
    try {
      const signal = AbortSignal.timeout(15000);
      await verifyAdminSession(signal, "read:exhibitions");
      const response = await fetch(
        `/api/v1/exhibitions/${encodeURIComponent(id)}`,
        { credentials: "same-origin", cache: "no-store", signal },
      );
      if (!response.ok) throw await entryResponseError(response);
      const item: unknown = await response.json();
      if (!isExhibition(item)) throw new Error();
      setSelection({ item, mode: "view" });
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401)
        void router.replace("/auth/login");
      else
        setDetailError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível abrir a exposição. Tente novamente.",
        );
    } finally {
      openLock.current = false;
      setOpening(false);
    }
  }

  return (
    <AdminLayout {...props} title="Exposições" section="exhibitions">
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Exposições
          </h1>
          <p>
            Planeje exposições, organize as datas e acompanhe a situação de cada
            registro.
          </p>
        </div>
        {canCreate && (
          <Link href="/admin/exposicoes/nova" className={styles.primaryButton}>
            <AdminIcon name="plus" />
            Cadastrar exposição
          </Link>
        )}
      </div>
      {selection?.mode === "view" && (
        <ExhibitionDetailsDialog
          item={selection.item}
          features={props.viewer.features}
          onClose={close}
          onSchedule={() =>
            setSelection({ item: selection.item, mode: "schedule" })
          }
          onDelete={() =>
            setSelection({ item: selection.item, mode: "delete" })
          }
          onCancel={() =>
            setSelection({ item: selection.item, mode: "cancel" })
          }
        />
      )}
      {selection && selection.mode !== "view" && (
        <ExhibitionActionDialog
          item={selection.item}
          mode={selection.mode}
          onClose={close}
          onSaved={(item) => {
            if (item) saved(item);
            else {
              setNotice("Rascunho excluído com sucesso.");
              close();
            }
          }}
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
        </div>
      )}
      {opening && <p role="status">Abrindo exposição…</p>}
      <ExhibitionHelp />
      <section className={ui.panel} aria-label="Gerenciar exposições">
        <div className={styles.panelHeading}>
          <div>
            <h2>Registros de exposição</h2>
            <p>
              Consulte o registro para ver os detalhes e as ações disponíveis.
            </p>
          </div>
          <button
            className={styles.iconButton}
            aria-label="Atualizar exposições"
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
            <label htmlFor="entry-search">Título ou código</label>
            <input
              id="entry-search"
              type="search"
              maxLength={100}
              placeholder="Buscar por título ou EX-000001"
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
              {Object.entries(exhibitionStatusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="entry-filter-type">Tipo</label>
            <select
              id="entry-filter-type"
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              {Object.entries(exhibitionTypeLabels).map(([value, label]) => (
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
              <strong>{entries.items.length}</strong>{" "}
              {entries.items.length === 1
                ? "exposição nesta página"
                : "exposições nesta página"}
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
            Carregando exposições…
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
            <h2>Nenhuma exposição encontrada</h2>
            <p>
              {search || status || type
                ? "Ajuste os filtros para encontrar outros registros."
                : "Comece cadastrando o título e o tipo da exposição."}
            </p>
            {!search && !status && !type && page === 1 && canCreate && (
              <Link
                href="/admin/exposicoes/nova"
                className={styles.primaryButton}
              >
                Cadastrar primeira exposição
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
                  <th scope="col">Exposição</th>
                  <th scope="col">Tipo</th>
                  <th scope="col">Situação</th>
                  <th scope="col">Início previsto</th>
                </tr>
              </thead>
              <tbody>
                {entries.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <button
                        className={styles.editLink}
                        disabled={opening}
                        onClick={() => void open(item.id)}
                        aria-label={`Consultar exposição ${item.code}`}
                      >
                        {item.title}
                      </button>
                      <small>{item.code}</small>
                    </td>
                    <td data-label="Tipo">
                      {exhibitionTypeLabels[item.exhibition_type]}
                    </td>
                    <td data-label="Situação">
                      <span className={styles.entryStatus}>
                        {exhibitionStatusLabels[item.status]}
                      </span>
                    </td>
                    <td data-label="Início previsto">
                      {item.starts_on
                        ? formatEntryDate(item.starts_on, true)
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
              <nav aria-label="Paginação de exposições">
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
