import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import CollectionDetailsDialog from "components/admin/collection-details-dialog";
import CollectionDeleteDialog from "components/admin/collection-delete-dialog";
import AdminIcon from "components/admin/icons";
import {
  CollectionEmpty,
  CollectionError,
  CollectionLoading,
  CollectionStats,
  CollectionList,
} from "components/admin/collection-ui";
import useCollections from "hooks/use-collections";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps, CollectionRecord } from "lib/admin/types";
import styles from "styles/admin.module.css";
import ui from "styles/collection-list.module.css";

export const getServerSideProps = requireAdmin("read:collections");
const PAGE_SIZE = 8;
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export default function CollectionsPage(props: AdminPageProps) {
  const { collections, loading, error, reload } = useCollections(props.allowed);
  const router = useRouter();
  const [deletingCollection, setDeletingCollection] =
    useState<CollectionRecord | null>(null);
  const [deletedName, setDeletedName] = useState("");
  const [selected, setSelected] = useState<CollectionRecord | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  function refreshAfterDeletion() {
    setDeletingCollection(null);
    reload();
    requestAnimationFrame(() => headingRef.current?.focus());
  }
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [dismissed, setDismissed] = useState(false);
  const canCreate = props.viewer.features.includes("create:collections");
  const filtered = collections.filter(
    (item) =>
      (filter === "all" || item.is_active === (filter === "active")) &&
      normalize(`${item.name} ${item.description || ""}`).includes(
        normalize(query.trim()),
      ),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const items = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const active = collections.filter((item) => item.is_active).length;
  const filters = [
    { value: "all", label: "Todas", count: collections.length },
    { value: "active", label: "Ativas", count: active },
    {
      value: "inactive",
      label: "Inativas",
      count: collections.length - active,
    },
  ];
  const hasFilters = !!query.trim() || filter !== "all";
  function clearFilters() {
    setQuery("");
    setFilter("all");
    setPage(1);
    searchRef.current?.focus();
  }
  const created =
    !dismissed && collections.some((item) => item.id === router.query.criada);

  const updated =
    !dismissed &&
    collections.some((item) => item.id === router.query.atualizada);

  return (
    <AdminLayout {...props} title="Coleções" section="collections">
      <div className={`${styles.pageHeading} ${ui.heading}`}>
        <div>
          <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Coleções
          </h1>
          <p>
            Reúna, descreva e organize os conjuntos que compõem a memória do
            museu.
          </p>
        </div>
        {canCreate && (
          <Link href="/admin/colecoes/nova" className={styles.primaryButton}>
            <AdminIcon name="plus" />
            Nova coleção
          </Link>
        )}
      </div>
      {selected && (
        <CollectionDetailsDialog
          item={selected}
          canReadAudit={props.viewer.features.includes("read:audit_events")}
          onClose={() => setSelected(null)}
        />
      )}
      {deletingCollection && (
        <CollectionDeleteDialog
          key={deletingCollection.id}
          collection={deletingCollection}
          onCancel={() => setDeletingCollection(null)}
          onRefresh={refreshAfterDeletion}
          onDeleted={() => {
            setDeletedName(deletingCollection.name);
            setDismissed(true);
            refreshAfterDeletion();
          }}
        />
      )}
      {deletedName && (
        <div className={styles.successNotice} role="status">
          <AdminIcon name="check" />
          <span>Coleção “{deletedName}” excluída com sucesso.</span>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Fechar mensagem de exclusão"
            onClick={() => setDeletedName("")}
          >
            <AdminIcon name="close" />
          </button>
        </div>
      )}
      {(created || updated) && (
        <div className={styles.successNotice} role="status">
          <AdminIcon name="check" />
          <span>
            {updated
              ? "Coleção atualizada com sucesso."
              : "Coleção cadastrada com sucesso."}
          </span>
          <button
            className={styles.iconButton}
            aria-label="Fechar mensagem"
            onClick={() => setDismissed(true)}
          >
            <AdminIcon name="close" />
          </button>
        </div>
      )}
      <CollectionStats
        collections={collections}
        loading={loading}
        failed={!!error}
      />
      <section
        className={`${styles.panel} ${ui.panel}`}
        aria-label="Gerenciar coleções"
      >
        <div className={ui.panelHeading}>
          <div>
            <h2>Explore as coleções</h2>
            <p>Consulte os conjuntos do acervo e acompanhe sua organização.</p>
          </div>
          <button
            type="button"
            className={styles.secondaryButton}
            aria-label="Atualizar coleções"
            title="Atualizar coleções"
            onClick={reload}
            disabled={loading}
          >
            <AdminIcon name="refresh" />
            Atualizar
          </button>
        </div>
        <div className={ui.searchRow}>
          <label htmlFor="collection-search">Buscar coleções</label>
          <div className={ui.search}>
            <AdminIcon name="search" />
            <input
              ref={searchRef}
              id="collection-search"
              type="search"
              placeholder="Nome ou descrição da coleção"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
        <div className={ui.filterRow}>
          <div
            className={ui.filters}
            role="group"
            aria-label="Filtrar por situação"
          >
            {filters.map((option) => (
              <button
                type="button"
                key={option.value}
                aria-pressed={filter === option.value}
                aria-controls="collection-results"
                onClick={() => {
                  setFilter(option.value);
                  setPage(1);
                }}
              >
                {option.label}
                <span>{loading || error ? "—" : option.count}</span>
              </button>
            ))}
          </div>
          {hasFilters && (
            <button
              type="button"
              className={ui.clearFilters}
              onClick={clearFilters}
            >
              <AdminIcon name="close" /> Limpar filtros
            </button>
          )}
        </div>
        <div className={ui.resultsSummary}>
          <p role="status">
            {loading ? (
              "Carregando coleções…"
            ) : error ? (
              "Consulta indisponível"
            ) : (
              <>
                <strong>{filtered.length.toLocaleString("pt-BR")}</strong>{" "}
                {filtered.length === 1
                  ? "coleção encontrada"
                  : "coleções encontradas"}
                {hasFilters ? " com os filtros atuais" : " no acervo"}
              </>
            )}
          </p>
        </div>
        <div id="collection-results" aria-busy={loading}>
          {loading ? (
            <CollectionLoading />
          ) : error ? (
            <CollectionError message={error} onRetry={reload} />
          ) : !collections.length ? (
            <CollectionEmpty canCreate={canCreate} />
          ) : !filtered.length ? (
            <div className={styles.empty}>
              <span className={styles.emptyIcon}>
                <AdminIcon name="search" />
              </span>
              <h2>Nenhuma coleção encontrada</h2>
              <p>Tente outro nome ou ajuste o filtro de situação.</p>
            </div>
          ) : (
            <CollectionList
              onView={setSelected}
              canReadAudit={props.viewer.features.includes("read:audit_events")}
              onDelete={
                props.viewer.features.includes("remove:collections")
                  ? setDeletingCollection
                  : undefined
              }
              canEdit={props.viewer.features.includes("update:collections")}
              items={items}
            />
          )}
        </div>
        {!loading && !error && filtered.length > 0 && (
          <div className={`${styles.pagination} ${ui.pagination}`}>
            <p aria-live="polite">
              Mostrando{" "}
              <strong>
                {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filtered.length)}
              </strong>{" "}
              de <strong>{filtered.length}</strong>{" "}
              {filtered.length === 1 ? "coleção" : "coleções"}
            </p>
            <nav aria-label="Paginação de coleções">
              <button
                className={styles.iconButton}
                aria-label="Página anterior"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <AdminIcon name="back" />
              </button>
              <span>
                Página {currentPage} de {pages}
              </span>
              <button
                className={styles.iconButton}
                aria-label="Próxima página"
                disabled={currentPage === pages}
                onClick={() => setPage(currentPage + 1)}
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
