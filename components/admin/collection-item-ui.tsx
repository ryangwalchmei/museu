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
import ui from "styles/item-list.module.css";
import AdminIcon from "./icons";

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
    {
      label: "Itens cadastrados",
      count: items.length,
      icon: "collections" as const,
      hint: "Todo o acervo registrado",
    },
    {
      label: "Em rascunho",
      icon: "edit" as const,
      hint: "Ainda não publicados",
      count: items.filter((item) => item.publication_status === "draft").length,
    },
    {
      label: "Publicados e ativos",
      icon: "check" as const,
      hint: "Disponíveis para consulta pública",
      count: items.filter(
        (item) => item.publication_status === "published" && item.is_active,
      ).length,
    },
  ];

  return (
    <section
      className={ui.stats}
      aria-label="Resumo dos itens"
      aria-busy={loading}
    >
      {stats.map((stat) => (
        <div key={stat.label} className={ui.stat}>
          <span className={ui.statIcon}>
            <AdminIcon name={stat.icon} />
          </span>
          <div>
            <p>{stat.label}</p>
            <strong>
              {loading || failed ? "—" : stat.count.toLocaleString("pt-BR")}
            </strong>
            <small>{stat.hint}</small>
          </div>
        </div>
      ))}
    </section>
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
      <div className={ui.itemActions}>
        <button
          className={styles.editLink}
          onClick={() => onView(item)}
          aria-label={`Consulta rápida de ${item.title}`}
          aria-haspopup="dialog"
        >
          Consulta rápida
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

  function identity(item: CollectionItemRecord) {
    return (
      <div className={ui.identity}>
        <span className={ui.recordCode}>{item.record_code}</span>
        <Link
          href={withAdminReturn(`/admin/pecas/${item.id}`, router.asPath)}
          className={ui.itemTitle}
        >
          {item.title}
        </Link>
        {item.object_name && (
          <p className={ui.objectName}>{item.object_name}</p>
        )}
      </div>
    );
  }

  if (view === "grid")
    return (
      <ul className={ui.grid} aria-label="Itens do acervo">
        {items.map((item) => (
          <li key={item.id} className={ui.card}>
            <div className={ui.cardTop}>
              <span className={ui.cardIcon}>
                <AdminIcon name="collections" />
              </span>
              <CollectionItemStatus item={item} />
            </div>
            {identity(item)}
            <p className={ui.description}>
              {item.description || "Este item ainda não tem uma descrição."}
            </p>
            <dl className={ui.cardMetadata}>
              <div>
                <dt>Catalogação</dt>
                <dd>{cataloguingLabels[item.cataloguing_status]}</dd>
              </div>
              <div>
                <dt>Cadastrado em</dt>
                <dd>
                  <time dateTime={item.created_at}>
                    {formatCollectionDate(item.created_at)}
                  </time>
                </dd>
              </div>
            </dl>
            {actions(item)}
          </li>
        ))}
      </ul>
    );

  return (
    <div className={ui.tableWrapper}>
      <table className={ui.table} role="table">
        <caption className={styles.srOnly}>Itens do acervo</caption>
        <thead role="rowgroup">
          <tr role="row">
            <th scope="col" role="columnheader">
              Item
            </th>
            <th scope="col" role="columnheader">
              Catalogação
            </th>
            <th scope="col" role="columnheader">
              Publicação
            </th>
            <th scope="col" role="columnheader">
              Cadastrado em
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {items.map((item) => (
            <tr key={item.id} role="row">
              <td role="cell">
                {identity(item)}
                {actions(item)}
              </td>
              <td role="cell" data-label="Catalogação">
                <span className={ui.cataloguing}>
                  {cataloguingLabels[item.cataloguing_status]}
                </span>
              </td>
              <td role="cell" data-label="Publicação">
                <CollectionItemStatus item={item} />
              </td>
              <td role="cell" data-label="Cadastrado em">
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
