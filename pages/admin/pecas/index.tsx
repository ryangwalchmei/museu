import useAdminListNavigation from "hooks/use-admin-list-navigation";
import { withAdminReturn } from "lib/admin/navigation";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import CollectionItemDeleteDialog from "components/admin/collection-item-delete-dialog";
import AdminIcon from "components/admin/icons";
import {
  CollectionItemStats,
  CollectionItemList,
} from "components/admin/collection-item-ui";
import CollectionItemDetailsDialog from "components/admin/collection-item-details-dialog";
import { publicationLabels } from "lib/admin/collection-items";
import useCollectionItems from "hooks/use-collection-items";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps, CollectionItemRecord } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("read:collection_items");
const PAGE_SIZE = 8;
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export default function CollectionItemsPage(props: AdminPageProps) {
  const { collectionItems, loading, error, reload } = useCollectionItems(
    props.allowed,
  );
  const router = useRouter();
  const [deletingItem, setDeletingItem] = useState<CollectionItemRecord | null>(
    null,
  );
  const [deletedName, setDeletedName] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  function refreshAfterDeletion() {
    setDeletingItem(null);
    reload();
    requestAnimationFrame(() => headingRef.current?.focus());
  }
  const navigation = useAdminListNavigation({
    busca: "",
    publicacao: "all",
    visualizacao: "list",
    ativos: "all",
    pagina: 1,
  });
  const {
    busca: query,
    publicacao: filter,
    ativos: activeFilter,
    pagina: page,
  } = navigation.values;
  const view = navigation.values.visualizacao === "grid" ? "grid" : "list";
  const setQuery = (value: string) => navigation.set("busca", value);
  const setFilter = (value: string) => navigation.set("publicacao", value);
  const setView = (value: string) => navigation.set("visualizacao", value);
  const setActiveFilter = (value: string) => navigation.set("ativos", value);
  const setPage = (value: number) => navigation.set("pagina", value);
  const consultation = router.query.consulta;
  const selected =
    collectionItems.find((item) => item.id === consultation) ?? null;

  function consult(item: CollectionItemRecord | null) {
    const query = { ...router.query };
    if (item) query.consulta = item.id;
    else delete query.consulta;
    void router.push({ pathname: router.pathname, query }, undefined, {
      shallow: true,
      scroll: false,
    });
  }
  const [dismissed, setDismissed] = useState(false);
  const canCreate = props.viewer.features.includes("create:collection_items");
  const filtered = collectionItems.filter(
    (item) =>
      (filter === "all" || item.publication_status === filter) &&
      (activeFilter === "all" ||
        item.is_active === (activeFilter === "active")) &&
      normalize(`${item.title} ${item.record_code}`).includes(
        normalize(query.trim()),
      ),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const items = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const filters = [
    { value: "all", label: "Todos", count: collectionItems.length },
    ...Object.entries(publicationLabels).map(([value, label]) => ({
      value,
      label,
      count: collectionItems.filter((item) => item.publication_status === value)
        .length,
    })),
  ];
  const created =
    !dismissed &&
    collectionItems.some((item) => item.id === router.query.criada);

  const updated =
    !dismissed &&
    collectionItems.some((item) => item.id === router.query.atualizado);

  return (
    <AdminLayout {...props} title="Itens do acervo" section="collection_items">
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Itens do acervo
          </h1>
          <p>
            Identifique, catalogue e publique os itens que compõem o acervo.
          </p>
        </div>
        <div className={styles.itemHeaderActions}>
          <Link href="/admin/pecas/ler-qr" className={styles.secondaryButton}>
            Ler QR Code
          </Link>
          {canCreate && (
            <Link
              href={withAdminReturn("/admin/pecas/novo", router.asPath)}
              className={styles.primaryButton}
            >
              <AdminIcon name="plus" />
              Cadastrar item
            </Link>
          )}
        </div>
      </div>
      {selected && (
        <CollectionItemDetailsDialog
          items={collectionItems}
          item={selected}
          features={props.viewer.features}
          onClose={() => consult(null)}
        />
      )}
      {deletingItem && (
        <CollectionItemDeleteDialog
          key={deletingItem.id}
          item={deletingItem}
          onCancel={() => setDeletingItem(null)}
          onRefresh={refreshAfterDeletion}
          onDeleted={() => {
            setDeletedName(deletingItem.title);
            setDismissed(true);
            refreshAfterDeletion();
          }}
        />
      )}
      {deletedName && (
        <div className={styles.successNotice} role="status">
          <AdminIcon name="check" />
          <span>Item “{deletedName}” excluído com sucesso.</span>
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
              ? "Item atualizado com sucesso."
              : "Item cadastrado com sucesso."}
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
      <CollectionItemStats
        items={collectionItems}
        loading={loading}
        failed={!!error}
      />
      <section className={styles.panel} aria-label="Gerenciar itens">
        <div className={styles.panelHeading}>
          <div>
            <h2>Gerenciar itens</h2>
            <p>Encontre e consulte os itens cadastrados.</p>
          </div>
          <button
            className={styles.iconButton}
            aria-label="Atualizar itens"
            title="Atualizar itens"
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
            aria-label="Filtrar por publicação"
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
              aria-label="Buscar itens"
              placeholder="Buscar por título ou código…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
        <div className={styles.toolbar}>
          <div className={styles.field}>
            <label htmlFor="item-active-filter">Situação</label>
            <select
              id="item-active-filter"
              value={activeFilter}
              onChange={(event) => {
                setActiveFilter(event.target.value);
                setPage(1);
              }}
            >
              <option value="all">Todos os itens</option>
              <option value="active">Ativos</option>
              <option value="inactive">Inativos</option>
            </select>
          </div>
          <div
            className={styles.filters}
            role="group"
            aria-label="Visualização"
          >
            <button
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
            >
              Lista
            </button>
            <button
              aria-pressed={view === "grid"}
              onClick={() => setView("grid")}
            >
              Grade
            </button>
          </div>
        </div>
        {loading ? (
          <div className={styles.loading} role="status">
            <span className={styles.spinner} />
            Carregando itens…
          </div>
        ) : error ? (
          <div className={styles.empty}>
            <p role="alert">{error}</p>
            <button className={styles.secondaryButton} onClick={reload}>
              Tentar novamente
            </button>
          </div>
        ) : !collectionItems.length ? (
          <div className={styles.empty}>
            <h2>Nenhum item cadastrado</h2>
            <p>Comece a registrar os itens do acervo.</p>
            {canCreate && (
              <Link
                href={withAdminReturn("/admin/pecas/novo", router.asPath)}
                className={styles.primaryButton}
              >
                Cadastrar primeiro item
              </Link>
            )}
          </div>
        ) : !filtered.length ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <AdminIcon name="search" />
            </span>
            <h2>Nenhum item encontrado</h2>
            <p>Tente outro título ou ajuste o filtro de publicação.</p>
            <button
              className={styles.secondaryButton}
              onClick={() => {
                setQuery("");
                setFilter("all");
                setActiveFilter("all");
                setPage(1);
              }}
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <CollectionItemList
            canReadAudit={props.viewer.features.includes("read:audit_events")}
            view={view}
            onView={consult}
            onDelete={
              props.viewer.features.includes("delete:collection_items")
                ? setDeletingItem
                : undefined
            }
            canEdit={props.viewer.features.includes("update:collection_items")}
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
              de <strong>{filtered.length}</strong> itens
            </p>
            <nav aria-label="Paginação de itens">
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
