import ui from "styles/admin-list-refresh.module.css";
import AuditHistoryLink from "./audit-history-link";
import Link from "next/link";
import { isMaterialReferenceUri } from "lib/admin/materials";
import { formatCollectionDate } from "lib/admin/client";
import type { MaterialRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export function MaterialStats({
  materials,
  loading,
  failed,
}: {
  materials: MaterialRecord[];
  loading: boolean;
  failed: boolean;
}) {
  const active = materials.filter((item) => item.is_active).length;
  const stats = [
    {
      label: "Total de materiais",
      value: materials.length,
      detail: "Organização do acervo",
      icon: "materials" as const,
    },
    {
      label: "Materiais ativos",
      value: active,
      detail: "Disponíveis para uso",
      icon: "check" as const,
    },
    {
      label: "Materiais inativos",
      value: materials.length - active,
      detail: "Mantidos no histórico",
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

export function MaterialStatus({ active }: { active: boolean }) {
  return (
    <span
      className={`${styles.statusBadge} ${active ? styles.activeStatus : styles.inactiveStatus}`}
    >
      <span />
      {active ? "Ativo" : "Inativo"}
    </span>
  );
}

export function MaterialTable({
  items,
  canEdit = false,
  canReadAudit = false,
  onDelete,
}: {
  items: MaterialRecord[];
  canEdit?: boolean;
  canReadAudit?: boolean;
  onDelete?: (material: MaterialRecord) => void;
}) {
  return (
    <div className={styles.tableWrapper}>
      <table className={ui.table}>
        <caption className={styles.srOnly}>Materiais do museu</caption>
        <thead>
          <tr>
            <th scope="col">Material</th>
            <th scope="col">Descrição</th>
            <th scope="col">Situação</th>
            <th scope="col">Cadastrado em</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                <div className={styles.collectionName}>
                  <span className={styles.collectionIcon}>
                    <AdminIcon name="materials" />
                  </span>
                  <div className={styles.collectionIdentity}>
                    <strong>{item.name}</strong>
                    <div className={styles.collectionActions}>
                      {item.reference_uri &&
                        isMaterialReferenceUri(item.reference_uri) && (
                          <a
                            href={item.reference_uri.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.editLink}
                            aria-label={`Abrir referência de ${item.name} em nova aba`}
                          >
                            <AdminIcon name="external" />
                            Referência
                          </a>
                        )}
                      <AuditHistoryLink
                        entity="materials"
                        id={item.id}
                        allowed={canReadAudit}
                      />
                      {canEdit && (
                        <Link
                          href={`/admin/materiais/${item.id}/editar`}
                          className={styles.editLink}
                          aria-label={`Editar material ${item.name}`}
                        >
                          <AdminIcon name="edit" />
                          Editar
                        </Link>
                      )}
                      {onDelete && (
                        <button
                          type="button"
                          className={styles.deleteLink}
                          aria-label={`Excluir material ${item.name}`}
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
                <MaterialStatus active={item.is_active} />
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

export function MaterialLoading() {
  return (
    <div className={styles.loading} role="status">
      <span className={styles.spinner} />
      Carregando materiais…
    </div>
  );
}

export function MaterialError({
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

export function MaterialEmpty({ canCreate }: { canCreate: boolean }) {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="materials" />
      </span>
      <h2>De que é feito o acervo?</h2>
      <p>
        Cadastre os materiais utilizados na composição dos itens. Os materiais
        cadastrados aparecerão aqui.
      </p>
      {canCreate && (
        <Link href="/admin/materiais/novo" className={styles.primaryButton}>
          <AdminIcon name="plus" />
          Cadastrar primeiro material
        </Link>
      )}
    </div>
  );
}
