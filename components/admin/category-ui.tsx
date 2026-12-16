import ui from "styles/admin-list-refresh.module.css";
import AuditHistoryLink from "./audit-history-link";
import Link from "next/link";
import { formatCollectionDate } from "lib/admin/client";
import type { CategoryRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export function CategoryStats({
  categories,
  loading,
  failed,
}: {
  categories: CategoryRecord[];
  loading: boolean;
  failed: boolean;
}) {
  const active = categories.filter((item) => item.is_active).length;
  const stats = [
    {
      label: "Total de categorias",
      value: categories.length,
      detail: "Organização do acervo",
      icon: "categories" as const,
    },
    {
      label: "Categorias ativas",
      value: active,
      detail: "Disponíveis para uso",
      icon: "check" as const,
    },
    {
      label: "Categorias inativas",
      value: categories.length - active,
      detail: "Mantidas no histórico",
      icon: "pause" as const,
    },
  ];
  return (
    <div className={styles.stats}>
      {stats.map((stat) => (
        <div key={stat.label} className={styles.statCard}>
          <div>
            <span>{stat.label}</span>
            <AdminIcon name={stat.icon} />
          </div>
          <strong>
            {loading || failed ? "—" : stat.value.toLocaleString("pt-BR")}
          </strong>
          <small>{stat.detail}</small>
        </div>
      ))}
    </div>
  );
}

export function CategoryStatus({ active }: { active: boolean }) {
  return (
    <span
      className={`${styles.statusBadge} ${active ? styles.activeStatus : styles.inactiveStatus}`}
    >
      <span />
      {active ? "Ativa" : "Inativa"}
    </span>
  );
}

export function CategoryTable({
  items,
  categories,
  canEdit = false,
  canReadAudit = false,
  onDelete,
}: {
  items: CategoryRecord[];
  categories: CategoryRecord[];
  canEdit?: boolean;
  canReadAudit?: boolean;
  onDelete?: (category: CategoryRecord) => void;
}) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  return (
    <div className={styles.tableWrapper}>
      <table className={ui.table}>
        <caption className={styles.srOnly}>Categorias do museu</caption>
        <thead>
          <tr>
            <th scope="col">Categoria</th>
            <th scope="col">Descrição</th>
            <th scope="col">Situação</th>
            <th scope="col">Cadastrada em</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <div className={styles.collectionName}>
                  <span className={styles.collectionIcon}>
                    <AdminIcon name="categories" />
                  </span>
                  <div className={styles.collectionIdentity}>
                    <strong>{item.name}</strong>
                    <span className={styles.categoryMetadata}>{item.code}</span>
                    <span className={styles.categoryMetadata}>
                      {item.parent_id
                        ? `Subcategoria de ${byId.get(item.parent_id)?.name ?? "categoria indisponível"}`
                        : "Categoria principal"}
                    </span>
                    <div className={styles.collectionActions}>
                      <AuditHistoryLink
                        entity="categories"
                        id={item.id}
                        allowed={canReadAudit}
                      />
                      {canEdit && (
                        <Link
                          href={`/admin/categorias/${item.id}/editar`}
                          className={styles.editLink}
                          aria-label={`Editar categoria ${item.name}`}
                        >
                          <AdminIcon name="edit" />
                          Editar
                        </Link>
                      )}
                      {onDelete && (
                        <button
                          type="button"
                          className={styles.deleteLink}
                          aria-label={`Excluir categoria ${item.name}`}
                          aria-haspopup="dialog"
                          onClick={() => onDelete(item)}
                        >
                          <AdminIcon name="trash" />
                          Excluir
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </td>
              <td data-label="Descrição">
                <span
                  className={styles.description}
                  title={item.description || undefined}
                >
                  {item.description || "Sem descrição."}
                </span>
              </td>
              <td data-label="Situação">
                <CategoryStatus active={item.is_active} />
              </td>
              <td data-label="Cadastrada em">
                <time dateTime={item.created_at}>
                  {formatCollectionDate(item.created_at)}
                </time>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function CategoryLoading() {
  return (
    <div className={styles.loading} role="status">
      <span className={styles.spinner} />
      Carregando categorias…
    </div>
  );
}

export function CategoryError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="info" />
      </span>
      <h2>Não foi possível carregar</h2>
      <p role="alert">{message}</p>
      <button className={styles.secondaryButton} onClick={onRetry}>
        <AdminIcon name="refresh" />
        Tentar novamente
      </button>
    </div>
  );
}

export function CategoryEmpty({ canCreate }: { canCreate: boolean }) {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="categories" />
      </span>
      <h2>Classifique o acervo com clareza</h2>
      <p>
        Crie categorias e subcategorias para organizar a classificação do
        acervo. As categorias cadastradas aparecerão aqui.
      </p>
      {canCreate && (
        <Link href="/admin/categorias/nova" className={styles.primaryButton}>
          <AdminIcon name="plus" />
          Cadastrar primeira categoria
        </Link>
      )}
    </div>
  );
}
