import ui from "styles/admin-list-refresh.module.css";
import AuditHistoryLink from "./audit-history-link";
import Link from "next/link";
import type { DocumentRecord } from "lib/admin/types";
import { accessLevelLabels } from "lib/admin/documents";
import { formatCollectionDate } from "lib/admin/client";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export function DocumentStatus({
  access,
}: {
  access: DocumentRecord["access_level"];
}) {
  return (
    <span
      className={`${styles.statusBadge} ${access === "public" ? styles.activeStatus : styles.inactiveStatus}`}
    >
      <span />
      {accessLevelLabels[access]}
    </span>
  );
}
export function DocumentStats({
  documents,
  loading,
  failed,
}: {
  documents: DocumentRecord[];
  loading: boolean;
  failed: boolean;
}) {
  const stats = [
    {
      label: "Total de documentos",
      value: documents.length,
      detail: "Memória documental do acervo",
      icon: "documents" as const,
    },
    {
      label: "Com arquivo digital",
      value: documents.filter((item) => item.storage_key).length,
      detail: "Arquivos preservados no museu",
      icon: "download" as const,
    },
    {
      label: "Documentos públicos",
      value: documents.filter((item) => item.access_level === "public").length,
      detail: "Disponíveis para leitores públicos",
      icon: "check" as const,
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
export function DocumentTable({
  items,
  canEdit,
  canReadAudit = false,
  onView,
  onDelete,
}: {
  items: DocumentRecord[];
  canEdit: boolean;
  canReadAudit?: boolean;
  onView: (item: DocumentRecord) => void;
  onDelete?: (item: DocumentRecord) => void;
}) {
  return (
    <div className={styles.tableWrapper}>
      <table className={ui.table}>
        <caption className={styles.srOnly}>Documentos do museu</caption>
        <thead>
          <tr>
            <th scope="col">Documento</th>
            <th scope="col">Tipo / suporte</th>
            <th scope="col">Acesso</th>
            <th scope="col">Cadastrado em</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <div className={styles.collectionName}>
                  <span className={styles.collectionIcon}>
                    <AdminIcon name="documents" />
                  </span>
                  <div className={styles.collectionIdentity}>
                    <strong>{item.title}</strong>
                    {item.reference_number && (
                      <small>{item.reference_number}</small>
                    )}
                    <div className={styles.collectionActions}>
                      <button
                        type="button"
                        className={`${styles.editLink} ${styles.documentViewButton}`}
                        onClick={() => onView(item)}
                        aria-label={`Consultar documento ${item.title}`}
                        aria-haspopup="dialog"
                      >
                        <AdminIcon name="documents" />
                        Consultar
                      </button>
                      <AuditHistoryLink
                        entity="documents"
                        id={item.id}
                        allowed={canReadAudit}
                      />
                      {canEdit && (
                        <Link
                          href={`/admin/documentos/${item.id}/editar`}
                          className={styles.editLink}
                          aria-label={`Editar documento ${item.title}`}
                        >
                          <AdminIcon name="edit" />
                          Editar
                        </Link>
                      )}
                      {onDelete && (
                        <button
                          type="button"
                          className={styles.deleteLink}
                          onClick={() => onDelete(item)}
                          aria-label={`Excluir documento ${item.title}`}
                          aria-haspopup="dialog"
                        >
                          <AdminIcon name="trash" />
                          Excluir
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </td>
              <td data-label="Tipo / suporte">
                <span className={styles.description}>{item.document_type}</span>
                <small>
                  {item.storage_key
                    ? "Arquivo digital"
                    : item.external_url
                      ? "Link externo"
                      : "Sem arquivo digital"}
                </small>
              </td>
              <td data-label="Acesso">
                <DocumentStatus access={item.access_level} />
              </td>
              <td data-label="Cadastrado em">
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
export function DocumentLoading() {
  return (
    <div className={styles.loading} role="status">
      <span className={styles.spinner} />
      Carregando documentos…
    </div>
  );
}
export function DocumentError({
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
export function DocumentEmpty({ canCreate }: { canCreate: boolean }) {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="documents" />
      </span>
      <h2>A memória também está nos documentos.</h2>
      <p>Reúna termos, inventários, relatórios e outros registros do acervo.</p>
      {canCreate && (
        <Link href="/admin/documentos/novo" className={styles.primaryButton}>
          <AdminIcon name="plus" />
          Cadastrar primeiro documento
        </Link>
      )}
    </div>
  );
}
