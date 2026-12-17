import ui from "styles/admin-list-refresh.module.css";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import CategoryDeleteDialog from "components/admin/category-delete-dialog";
import AdminIcon from "components/admin/icons";
import {
  CategoryEmpty,
  CategoryError,
  CategoryLoading,
  CategoryStats,
  CategoryTable,
} from "components/admin/category-ui";
import useCategories from "hooks/use-categories";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps, CategoryRecord } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("read:categories");
const PAGE_SIZE = 8;
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export default function CategoriesPage(props: AdminPageProps) {
  const { categories, loading, error, reload } = useCategories(props.allowed);
  const router = useRouter();
  const [deletingCategory, setDeletingCategory] =
    useState<CategoryRecord | null>(null);
  const [deletedName, setDeletedName] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  function refreshAfterDeletion() {
    setDeletingCategory(null);
    reload();
    requestAnimationFrame(() => headingRef.current?.focus());
  }
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [dismissed, setDismissed] = useState(false);
  const canCreate = props.viewer.features.includes("create:categories");
  const filtered = categories.filter(
    (item) =>
      (filter === "all" || item.is_active === (filter === "active")) &&
      normalize(`${item.code} ${item.name} ${item.description || ""}`).includes(
        normalize(query.trim()),
      ),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const items = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const active = categories.filter((item) => item.is_active).length;
  const filters = [
    { value: "all", label: "Todas", count: categories.length },
    { value: "active", label: "Ativas", count: active },
    {
      value: "inactive",
      label: "Inativas",
      count: categories.length - active,
    },
  ];
  const created =
    !dismissed && categories.some((item) => item.id === router.query.criada);

  const updated =
    !dismissed &&
    categories.some((item) => item.id === router.query.atualizada);

  return (
    <AdminLayout {...props} title="Categorias" section="categories">
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Categorias
          </h1>
          <p>
            Organize a classificação do acervo em categorias e subcategorias.
          </p>
        </div>
        {canCreate && (
          <Link href="/admin/categorias/nova" className={styles.primaryButton}>
            <AdminIcon name="plus" />
            Cadastrar categoria
          </Link>
        )}
      </div>
      {deletingCategory && (
        <CategoryDeleteDialog
          key={deletingCategory.id}
          category={deletingCategory}
          onCancel={() => setDeletingCategory(null)}
          onRefresh={refreshAfterDeletion}
          onDeleted={() => {
            setDeletedName(deletingCategory.name);
            setDismissed(true);
            refreshAfterDeletion();
          }}
        />
      )}
      {deletedName && (
        <div className={styles.successNotice} role="status">
          <AdminIcon name="check" />
          <span>Categoria “{deletedName}” excluída com sucesso.</span>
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
              ? "Categoria atualizada com sucesso."
              : "Categoria cadastrada com sucesso."}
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
      <CategoryStats
        categories={categories}
        loading={loading}
        failed={!!error}
      />
      <section className={ui.panel} aria-label="Gerenciar categorias">
        <div className={styles.panelHeading}>
          <div>
            <h2>Gerenciar categorias</h2>
            <p>Encontre e consulte as categorias cadastradas.</p>
          </div>
          <button
            className={styles.iconButton}
            aria-label="Atualizar categorias"
            title="Atualizar categorias"
            onClick={reload}
            disabled={loading}
          >
            <AdminIcon name="refresh" />
          </button>
        </div>
        <div className={`${styles.toolbar} ${ui.catalogToolbar}`}>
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
              aria-label="Buscar categorias"
              placeholder="Buscar por código, nome ou descrição…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
        {!loading && !error && (
          <div className={ui.summary}>
            <p>
              <strong>{filtered.length}</strong> categorias{" "}
              {query.trim() || filter !== "all"
                ? "com os filtros selecionados"
                : "no cadastro"}
            </p>
            {(query.trim() || filter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                  setFilter("all");
                }}
              >
                Limpar filtros
              </button>
            )}
          </div>
        )}
        {loading ? (
          <CategoryLoading />
        ) : error ? (
          <CategoryError message={error} onRetry={reload} />
        ) : !categories.length ? (
          <CategoryEmpty canCreate={canCreate} />
        ) : !filtered.length ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <AdminIcon name="search" />
            </span>
            <h2>Nenhuma categoria encontrada</h2>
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
          <CategoryTable
            canReadAudit={props.viewer.features.includes("read:audit_events")}
            categories={categories}
            onDelete={
              props.viewer.features.includes("remove:categories")
                ? setDeletingCategory
                : undefined
            }
            canEdit={props.viewer.features.includes("update:categories")}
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
              de <strong>{filtered.length}</strong> categorias
            </p>
            <nav aria-label="Paginação de categorias">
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
