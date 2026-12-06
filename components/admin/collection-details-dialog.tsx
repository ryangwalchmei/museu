import AuditHistoryLink from "./audit-history-link";
import { useRef } from "react";
import type { CollectionRecord } from "lib/admin/types";
import { formatCollectionDate } from "lib/admin/client";
import AdminDialog from "./admin-dialog";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export default function CollectionDetailsDialog({
  item,
  onClose,
  canReadAudit = false,
}: {
  item: CollectionRecord;
  canReadAudit?: boolean;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  return (
    <AdminDialog
      titleId="collection-details-title"
      initialFocus={closeRef}
      busy={false}
      onClose={onClose}
    >
      <div className={styles.mediaPreviewHeading}>
        <div>
          <p className={styles.eyebrow}>COLEÇÃO DO ACERVO</p>
          <h2 id="collection-details-title">{item.name}</h2>
        </div>
        <button
          ref={closeRef}
          type="button"
          className={styles.iconButton}
          onClick={onClose}
          aria-label="Fechar coleção"
        >
          <AdminIcon name="close" />
        </button>
      </div>
      <div className={styles.documentDetails}>
        <AuditHistoryLink
          entity="collections"
          id={item.id}
          allowed={canReadAudit}
        />
        <dl>
          <dt>Situação</dt>
          <dd>{item.is_active ? "Ativa" : "Inativa"}</dd>
          <dt>Descrição</dt>
          <dd className={styles.collectionDetailsDescription}>
            {item.description || "Sem descrição."}
          </dd>
          <dt>Cadastrada em</dt>
          <dd>{formatCollectionDate(item.created_at)}</dd>
          <dt>Atualizada em</dt>
          <dd>{formatCollectionDate(item.updated_at)}</dd>
        </dl>
      </div>
    </AdminDialog>
  );
}
