import ui from "styles/admin-list-refresh.module.css";
import AuditHistoryLink from "./audit-history-link";
import Link from "next/link";
import { agentTypeLabels } from "lib/admin/agents";
import { formatCollectionDate } from "lib/admin/client";
import type { AgentRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export function AgentStats({
  agents,
  loading,
  failed,
}: {
  agents: AgentRecord[];
  loading: boolean;
  failed: boolean;
}) {
  const active = agents.filter((item) => item.is_active).length;
  const stats = [
    {
      label: "Total de agentes",
      value: agents.length,
      detail: "Organização do acervo",
      icon: "agents" as const,
    },
    {
      label: "Agentes ativos",
      value: active,
      detail: "Disponíveis para uso",
      icon: "check" as const,
    },
    {
      label: "Agentes inativos",
      value: agents.length - active,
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

export function AgentStatus({ active }: { active: boolean }) {
  return (
    <span
      className={`${styles.statusBadge} ${active ? styles.activeStatus : styles.inactiveStatus}`}
    >
      <span />
      {active ? "Ativo" : "Inativo"}
    </span>
  );
}

export function AgentTable({
  items,
  canEdit = false,
  canReadAudit = false,
  onDelete,
}: {
  items: AgentRecord[];
  canEdit?: boolean;
  canReadAudit?: boolean;
  onDelete?: (agent: AgentRecord) => void;
}) {
  return (
    <div className={styles.tableWrapper}>
      <table className={ui.table}>
        <caption className={styles.srOnly}>Agentes do museu</caption>
        <thead>
          <tr>
            <th scope="col">Agente</th>
            <th scope="col">Tipo</th>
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
                    <AdminIcon name="agents" />
                  </span>
                  <div className={styles.collectionIdentity}>
                    <strong>{item.name}</strong>
                    <span className={styles.categoryMetadata}>
                      {agentTypeLabels[item.agent_type]}
                    </span>
                    {item.alternative_names.length > 0 && (
                      <span className={styles.categoryMetadata}>
                        {item.alternative_names.join(" · ")}
                      </span>
                    )}
                    <div className={styles.collectionActions}>
                      <AuditHistoryLink
                        entity="agents"
                        id={item.id}
                        allowed={canReadAudit}
                      />
                      {canEdit && (
                        <Link
                          href={`/admin/agentes/${item.id}/editar`}
                          className={styles.editLink}
                          aria-label={`Editar agente ${item.name}`}
                        >
                          <AdminIcon name="edit" />
                          Editar
                        </Link>
                      )}
                      {onDelete && (
                        <button
                          type="button"
                          className={styles.deleteLink}
                          aria-label={`Excluir agente ${item.name}`}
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
                <span>{agentTypeLabels[item.agent_type]}</span>
              </td>
              <td data-label="Situação">
                <AgentStatus active={item.is_active} />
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

export function AgentLoading() {
  return (
    <div className={styles.loading} role="status">
      <span className={styles.spinner} />
      Carregando agentes…
    </div>
  );
}

export function AgentError({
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

export function AgentEmpty({ canCreate }: { canCreate: boolean }) {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="agents" />
      </span>
      <h2>As pessoas também contam a história</h2>
      <p>
        Registre pessoas, organizações, famílias e grupos ligados ao acervo. Os
        agentes cadastrados aparecerão aqui.
      </p>
      {canCreate && (
        <Link href="/admin/agentes/novo" className={styles.primaryButton}>
          <AdminIcon name="plus" />
          Cadastrar primeiro agente
        </Link>
      )}
    </div>
  );
}
