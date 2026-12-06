import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import CollectionDeleteDialog from "components/admin/collection-delete-dialog";
import AdminIcon from "components/admin/icons";
import {
  CollectionEmpty,
  CollectionError,
  CollectionLoading,
  CollectionStats,
  CollectionTable,
} from "components/admin/collection-ui";
import useCollections from "hooks/use-collections";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps, CollectionRecord } from "lib/admin/types";
import styles from "styles/admin.module.css";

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
  const created =
    !dismissed && collections.some((item) => item.id === router.query.criada);

  const updated =
    !dismissed &&
    collections.some((item) => item.id === router.query.atualizada);

  return (
    <AdminLayout {...props} title="Coleções" section="collections">
      <div className={styles.pageHeading}>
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
      <section className={styles.panel} aria-label="Gerenciar coleções">
        <div className={styles.panelHeading}>
          <div>
            <h2>Gerenciar coleções</h2>
            <p>Encontre e consulte as coleções cadastradas.</p>
          </div>
          <button
            className={styles.iconButton}
            aria-label="Atualizar coleções"
            title="Atualizar coleções"
            onClick={reload}
            disabled={loading}
          >
            <AdminIcon name="refresh" />
          </button>
        </div>
        <div className={styles.toolbar}>
          <div
            className={styles.filters}
            role="group"
            aria-label="Filtrar por situação"
          >
            {filters.map((option) => (
              <button
                key={option.value}
                aria-pressed={filter === option.value}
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
          <div className={styles.search}>
            <AdminIcon name="search" />
            <input
              type="search"
              aria-label="Buscar coleções"
              placeholder="Buscar por nome ou descrição…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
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
            <button
              className={styles.secondaryButton}
              onClick={() => {
                setQuery("");
                setFilter("all");
                setPage(1);
              }}
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <CollectionTable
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
        {!loading && !error && filtered.length > 0 && (
          <div className={styles.pagination}>
            <p aria-live="polite">
              Mostrando{" "}
              <strong>
                {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filtered.length)}
              </strong>{" "}
              de <strong>{filtered.length}</strong> coleções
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
