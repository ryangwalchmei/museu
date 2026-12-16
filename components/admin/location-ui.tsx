import ui from "styles/admin-list-refresh.module.css";
import AuditHistoryLink from "./audit-history-link";
import Link from "next/link";
import { locationTypeLabels } from "lib/admin/locations";
import { formatCollectionDate } from "lib/admin/client";
import type { LocationRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export function LocationStats({
  locations,
  loading,
  failed,
}: {
  locations: LocationRecord[];
  loading: boolean;
  failed: boolean;
}) {
  const active = locations.filter((item) => item.is_active).length;
  const stats = [
    {
      label: "Total de localizações",
      value: locations.length,
      detail: "Organização do acervo",
      icon: "locations" as const,
    },
    {
      label: "Localizações ativas",
      value: active,
      detail: "Disponíveis para uso",
      icon: "check" as const,
    },
    {
      label: "Localizações inativas",
      value: locations.length - active,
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

export function LocationStatus({ active }: { active: boolean }) {
  return (
    <span
      className={`${styles.statusBadge} ${active ? styles.activeStatus : styles.inactiveStatus}`}
    >
      <span />
      {active ? "Ativa" : "Inativa"}
    </span>
  );
}

export function LocationTable({
  items,
  locations,
  canEdit = false,
  canReadAudit = false,
  onDelete,
}: {
  items: LocationRecord[];
  locations: LocationRecord[];
  canEdit?: boolean;
  canReadAudit?: boolean;
  onDelete?: (location: LocationRecord) => void;
}) {
  const byId = new Map(locations.map((location) => [location.id, location]));
  return (
    <div className={styles.tableWrapper}>
      <table className={ui.table}>
        <caption className={styles.srOnly}>Localizações do museu</caption>
        <thead>
          <tr>
            <th scope="col">Localização</th>
            <th scope="col">Tipo</th>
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
                    <AdminIcon name="locations" />
                  </span>
                  <div className={styles.collectionIdentity}>
                    <strong>{item.name}</strong>
                    <span className={styles.categoryMetadata}>
                      {item.code} · {locationTypeLabels[item.location_type]}
                    </span>
                    <span className={styles.categoryMetadata}>
                      {item.parent_id
                        ? `Dentro de ${byId.get(item.parent_id)?.name ?? "localização indisponível"}`
                        : "Localização principal"}
                    </span>
                    <div className={styles.collectionActions}>
                      <AuditHistoryLink
                        entity="locations"
                        id={item.id}
                        allowed={canReadAudit}
                      />
                      {canEdit && (
                        <Link
                          href={`/admin/localizacoes/${item.id}/editar`}
                          className={styles.editLink}
                          aria-label={`Editar localização ${item.name}`}
                        >
                          <AdminIcon name="edit" />
                          Editar
                        </Link>
                      )}
                      {onDelete && (
                        <button
                          type="button"
                          className={styles.deleteLink}
                          aria-label={`Excluir localização ${item.name}`}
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
              <td data-label="Tipo">
                <span>{locationTypeLabels[item.location_type]}</span>
              </td>
              <td data-label="Situação">
                <LocationStatus active={item.is_active} />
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

export function LocationLoading() {
  return (
    <div className={styles.loading} role="status">
      <span className={styles.spinner} />
      Carregando localizações…
    </div>
  );
}

export function LocationError({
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

export function LocationEmpty({ canCreate }: { canCreate: boolean }) {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="locations" />
      </span>
      <h2>Cado item, em seu lugar</h2>
      <p>
        Registre os espaços de exposição e guarda do acervo. As localizações
        cadastradas aparecerão aqui.
      </p>
      {canCreate && (
        <Link href="/admin/localizacoes/nova" className={styles.primaryButton}>
          <AdminIcon name="plus" />
          Cadastrar primeira localização
        </Link>
      )}
    </div>
  );
}
