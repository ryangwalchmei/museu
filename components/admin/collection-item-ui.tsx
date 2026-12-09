import { useRouter } from "next/router";
import { withAdminReturn } from "lib/admin/navigation";
import AuditHistoryLink from "./audit-history-link";
import Link from "next/link";
import type { CollectionItemRecord } from "lib/admin/types";
import {
  publicationLabels,
  cataloguingLabels,
} from "lib/admin/collection-items";
import { formatCollectionDate } from "lib/admin/client";
import styles from "styles/admin.module.css";

export function CollectionItemStats({
  items,
  loading,
  failed,
}: {
  items: CollectionItemRecord[];
  loading: boolean;
  failed: boolean;
}) {
  const stats = [
    { label: "Itens cadastrados", count: items.length },
    {
      label: "Em rascunho",
      count: items.filter((item) => item.publication_status === "draft").length,
    },
    {
      label: "Publicados e ativos",
      count: items.filter(
        (item) => item.publication_status === "published" && item.is_active,
      ).length,
    },
  ];

  return (
    <div className={styles.stats}>
      {stats.map((stat) => (
        <div key={stat.label} className={styles.statCard}>
          <div>
            <span>{stat.label}</span>
          </div>
          <strong>
            {loading || failed ? "—" : stat.count.toLocaleString("pt-BR")}
          </strong>
        </div>
      ))}
    </div>
  );
}

export function CollectionItemStatus({ item }: { item: CollectionItemRecord }) {
  return (
    <span
      className={`${styles.statusBadge} ${item.is_active && item.publication_status === "published" ? styles.activeStatus : styles.inactiveStatus}`}
    >
      {item.is_active ? publicationLabels[item.publication_status] : "Inativo"}
      {item.is_featured ? " · Destaque" : ""}
    </span>
  );
}

type ItemsProps = {
  items: CollectionItemRecord[];
  canEdit: boolean;
  canReadAudit?: boolean;
  onView: (item: CollectionItemRecord) => void;
  onDelete?: (item: CollectionItemRecord) => void;
  view: "list" | "grid";
};

export function CollectionItemList({
  items,
  canEdit,
  canReadAudit = false,
  onView,
  onDelete,
  view,
}: ItemsProps) {
  const router = useRouter();

  function actions(item: CollectionItemRecord) {
    return (
      <div className={`${styles.collectionActions} ${styles.itemActions}`}>
        <button
          className={styles.editLink}
          onClick={() => onView(item)}
          aria-label={`Consultar item ${item.title}`}
          aria-haspopup="dialog"
        >
          Consultar
        </button>
        <AuditHistoryLink
          entity="collection_items"
          id={item.id}
          allowed={canReadAudit}
        />
        {canEdit && (
          <Link
            className={styles.editLink}
            href={withAdminReturn(
              `/admin/pecas/${item.id}/editar`,
              router.asPath,
            )}
            aria-label={`Editar item ${item.title}`}
          >
            Editar
          </Link>
        )}
        {onDelete && (
          <button
            className={styles.deleteLink}
            onClick={() => onDelete(item)}
            aria-label={`Excluir item ${item.title}`}
            aria-haspopup="dialog"
          >
            Excluir
          </button>
        )}
      </div>
    );
  }

  if (view === "grid")
    return (
      <div className={styles.mediaGrid}>
        {items.map((item) => (
          <article key={item.id} className={styles.mediaCard}>
            <div className={styles.mediaCardBody}>
              <CollectionItemStatus item={item} />
              <h3 title={item.title}>{item.title}</h3>
              <p className={styles.mediaCredit}>{item.record_code}</p>
              <p className={styles.description}>
                {item.description || "Sem descrição."}
              </p>
              {actions(item)}
            </div>
          </article>
        ))}
      </div>
    );

  return (
    <div className={styles.tableWrapper}>
      <table className={styles.table}>
        <caption className={styles.srOnly}>Itens do acervo</caption>
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Catalogação</th>
            <th scope="col">Publicação</th>
            <th scope="col">Cadastrada em</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <div className={styles.collectionIdentity}>
                  <strong>{item.title}</strong>
                  <span>{item.record_code}</span>
                  {actions(item)}
                </div>
              </td>
              <td>{cataloguingLabels[item.cataloguing_status]}</td>
              <td>
                <CollectionItemStatus item={item} />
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
