import ui from "styles/admin-list-refresh.module.css";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import MaterialDeleteDialog from "components/admin/material-delete-dialog";
import AdminIcon from "components/admin/icons";
import {
  MaterialEmpty,
  MaterialError,
  MaterialLoading,
  MaterialStats,
  MaterialTable,
} from "components/admin/material-ui";
import useMaterials from "hooks/use-materials";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps, MaterialRecord } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("read:materials");
const PAGE_SIZE = 8;
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export default function MaterialsPage(props: AdminPageProps) {
  const { materials, loading, error, reload } = useMaterials(props.allowed);
  const router = useRouter();
  const [deletingMaterial, setDeletingMaterial] =
    useState<MaterialRecord | null>(null);
  const [deletedName, setDeletedName] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  function refreshAfterDeletion() {
    setDeletingMaterial(null);
    reload();
    requestAnimationFrame(() => headingRef.current?.focus());
  }
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [dismissed, setDismissed] = useState(false);
  const canCreate = props.viewer.features.includes("create:materials");
  const filtered = materials.filter(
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
  const active = materials.filter((item) => item.is_active).length;
  const filters = [
    { value: "all", label: "Todos", count: materials.length },
    { value: "active", label: "Ativos", count: active },
    {
      value: "inactive",
      label: "Inativos",
      count: materials.length - active,
    },
  ];
  const created =
    !dismissed && materials.some((item) => item.id === router.query.criada);

  const updated =
    !dismissed && materials.some((item) => item.id === router.query.atualizado);

  return (
    <AdminLayout {...props} title="Materiais" section="materials">
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Materiais
          </h1>
          <p>
            Organize os materiais que compõem os itens e padronize sua
            identificação.
          </p>
        </div>
        {canCreate && (
          <Link href="/admin/materiais/novo" className={styles.primaryButton}>
            <AdminIcon name="plus" />
            Cadastrar material
          </Link>
        )}
      </div>
      {deletingMaterial && (
        <MaterialDeleteDialog
          key={deletingMaterial.id}
          material={deletingMaterial}
          onCancel={() => setDeletingMaterial(null)}
          onRefresh={refreshAfterDeletion}
          onDeleted={() => {
            setDeletedName(deletingMaterial.name);
            setDismissed(true);
            refreshAfterDeletion();
          }}
        />
      )}
      {deletedName && (
        <div className={styles.successNotice} role="status">
          <AdminIcon name="check" />
          <span>Material “{deletedName}” excluído com sucesso.</span>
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
              ? "Material atualizado com sucesso."
              : "Material cadastrado com sucesso."}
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
      <MaterialStats materials={materials} loading={loading} failed={!!error} />
      <section className={ui.panel} aria-label="Gerenciar materiais">
        <div className={styles.panelHeading}>
          <div>
            <h2>Gerenciar materiais</h2>
            <p>Encontre e consulte os materiais cadastrados.</p>
          </div>
          <button
            className={styles.iconButton}
            aria-label="Atualizar materiais"
            title="Atualizar materiais"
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
              aria-label="Buscar materiais"
              placeholder="Buscar por nome ou descrição…"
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
              <strong>{filtered.length}</strong> materiais{" "}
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
          <MaterialLoading />
        ) : error ? (
          <MaterialError message={error} onRetry={reload} />
        ) : !materials.length ? (
          <MaterialEmpty canCreate={canCreate} />
        ) : !filtered.length ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <AdminIcon name="search" />
            </span>
            <h2>Nenhum material encontrado</h2>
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
          <MaterialTable
            canReadAudit={props.viewer.features.includes("read:audit_events")}
            onDelete={
              props.viewer.features.includes("delete:materials")
                ? setDeletingMaterial
                : undefined
            }
            canEdit={props.viewer.features.includes("update:materials")}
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
              de <strong>{filtered.length}</strong> materiais
            </p>
            <nav aria-label="Paginação de materiais">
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
