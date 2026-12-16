import AuditHistoryLink from "./audit-history-link";
import Link from "next/link";
import { formatCollectionDate } from "lib/admin/client";
import type { CollectionRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";
import ui from "styles/collection-list.module.css";

export function CollectionStats({
  collections,
  loading,
  failed,
}: {
  collections: CollectionRecord[];
  loading: boolean;
  failed: boolean;
}) {
  const active = collections.filter((item) => item.is_active).length;
  const stats = [
    {
      label: "Total de coleções",
      value: collections.length,
      detail: "Organização do acervo",
      icon: "collections" as const,
    },
    {
      label: "Coleções ativas",
      value: active,
      detail: "Disponíveis para uso",
      icon: "check" as const,
    },
    {
      label: "Coleções inativas",
      value: collections.length - active,
      detail: "Mantidas no histórico",
      icon: "pause" as const,
    },
  ];
  return (
    <div className={ui.stats}>
      {stats.map((stat) => (
        <div key={stat.label} className={ui.stat}>
          <span className={ui.statIcon}>
            <AdminIcon name={stat.icon} />
          </span>
          <div>
            <p>{stat.label}</p>
            <strong>
              {loading || failed ? "—" : stat.value.toLocaleString("pt-BR")}
            </strong>
            <small>{stat.detail}</small>
          </div>
        </div>
      ))}
    </div>
  );
}

export function CollectionStatus({ active }: { active: boolean }) {
  return (
    <span
      className={`${styles.statusBadge} ${active ? styles.activeStatus : styles.inactiveStatus}`}
    >
      <span />
      {active ? "Ativa" : "Inativa"}
    </span>
  );
}

export function CollectionList({
  items,
  canEdit = false,
  canReadAudit = false,
  onDelete,
  onView,
}: {
  items: CollectionRecord[];
  canEdit?: boolean;
  canReadAudit?: boolean;
  onDelete?: (collection: CollectionRecord) => void;
  onView: (collection: CollectionRecord) => void;
}) {
  return (
    <ul className={ui.grid} aria-label="Coleções do museu">
      {items.map((item) => (
        <li key={item.id} className={ui.card}>
          <div className={ui.cardTop}>
            <span className={ui.collectionIcon}>
              <AdminIcon name="collections" />
            </span>
            <CollectionStatus active={item.is_active} />
          </div>
          <h3>
            <button
              type="button"
              className={ui.title}
              onClick={() => onView(item)}
              aria-haspopup="dialog"
            >
              {item.name}
            </button>
          </h3>
          <p className={ui.description}>
            {item.description || "Esta coleção ainda não tem uma descrição."}
          </p>
          <div className={ui.metadata}>
            <span>Cadastrada em</span>
            <time dateTime={item.created_at}>
              {formatCollectionDate(item.created_at)}
            </time>
          </div>
          <div className={ui.actions}>
            <button
              type="button"
              className={ui.viewButton}
              onClick={() => onView(item)}
              aria-label={`Ver coleção ${item.name}`}
              aria-haspopup="dialog"
            >
              Ver coleção <AdminIcon name="arrow" />
            </button>
            <div className={ui.management}>
              <AuditHistoryLink
                entity="collections"
                id={item.id}
                allowed={canReadAudit}
              />
              {canEdit && (
                <Link
                  href={`/admin/colecoes/${item.id}/editar`}
                  className={styles.editLink}
                  aria-label={`Editar coleção ${item.name}`}
                >
                  <AdminIcon name="edit" />
                  Editar
                </Link>
              )}
              {onDelete && (
                <button
                  type="button"
                  className={styles.deleteLink}
                  aria-label={`Excluir coleção ${item.name}`}
                  aria-haspopup="dialog"
                  onClick={() => onDelete(item)}
                >
                  <AdminIcon name="trash" />
                  Excluir
                </button>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function CollectionLoading() {
  return (
    <div className={styles.loading} role="status">
      <span className={styles.spinner} />
      Carregando coleções…
    </div>
  );
}

export function CollectionError({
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

export function CollectionEmpty({ canCreate }: { canCreate: boolean }) {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="collections" />
      </span>
      <h2>O acervo começa com uma coleção</h2>
      <p>
        Organize os conjuntos que contam a história do museu. As coleções
        cadastradas aparecerão aqui.
      </p>
      {canCreate && (
        <Link href="/admin/colecoes/nova" className={styles.primaryButton}>
          <AdminIcon name="plus" />
          Cadastrar primeira coleção
        </Link>
      )}
    </div>
  );
}
