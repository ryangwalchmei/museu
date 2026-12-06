import AuditHistoryLink from "./audit-history-link";
import Link from "next/link";
import { formatCollectionDate } from "lib/admin/client";
import type { CollectionRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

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

export function CollectionTable({
  items,
  canEdit = false,
  canReadAudit = false,
  onDelete,
}: {
  items: CollectionRecord[];
  canEdit?: boolean;
  canReadAudit?: boolean;
  onDelete?: (collection: CollectionRecord) => void;
}) {
  return (
    <div className={styles.tableWrapper}>
      <table className={styles.table}>
        <caption className={styles.srOnly}>Coleções do museu</caption>
        <thead>
          <tr>
            <th scope="col">Coleção</th>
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
                    <AdminIcon name="collections" />
                  </span>
                  <div className={styles.collectionIdentity}>
                    <strong>{item.name}</strong>
                    <div className={styles.collectionActions}>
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
                </div>
              </td>
              <td>
                <span
                  className={styles.description}
                  title={item.description || undefined}
                >
                  {item.description || "Sem descrição."}
                </span>
              </td>
              <td>
                <CollectionStatus active={item.is_active} />
              </td>
              <td>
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
