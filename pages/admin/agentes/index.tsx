import ui from "styles/admin-list-refresh.module.css";
import Link from "next/link";
import { agentTypeLabels } from "lib/admin/agents";
import { useRouter } from "next/router";
import { useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import AgentDeleteDialog from "components/admin/agent-delete-dialog";
import AdminIcon from "components/admin/icons";
import {
  AgentEmpty,
  AgentError,
  AgentLoading,
  AgentStats,
  AgentTable,
} from "components/admin/agent-ui";
import useAgents from "hooks/use-agents";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps, AgentRecord } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("read:agents");
const PAGE_SIZE = 8;
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export default function AgentsPage(props: AdminPageProps) {
  const { agents, loading, error, reload } = useAgents(props.allowed);
  const router = useRouter();
  const [deletingAgent, setDeletingAgent] = useState<AgentRecord | null>(null);
  const [deletedName, setDeletedName] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  function refreshAfterDeletion() {
    setDeletingAgent(null);
    reload();
    requestAnimationFrame(() => headingRef.current?.focus());
  }
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [dismissed, setDismissed] = useState(false);
  const canCreate = props.viewer.features.includes("create:agents");
  const filtered = agents.filter(
    (item) =>
      (filter === "all" || item.is_active === (filter === "active")) &&
      (typeFilter === "all" || item.agent_type === typeFilter) &&
      normalize(
        `${item.name} ${item.alternative_names.join(" ")} ${agentTypeLabels[item.agent_type]}`,
      ).includes(normalize(query.trim())),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const items = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const active = agents.filter((item) => item.is_active).length;
  const filters = [
    { value: "all", label: "Todos", count: agents.length },
    { value: "active", label: "Ativos", count: active },
    {
      value: "inactive",
      label: "Inativos",
      count: agents.length - active,
    },
  ];
  const created =
    !dismissed && agents.some((item) => item.id === router.query.criado);

  const updated =
    !dismissed && agents.some((item) => item.id === router.query.atualizado);

  return (
    <AdminLayout {...props} title="Agentes" section="agents">
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Agentes
          </h1>
          <p>
            Organize as pessoas, organizações e grupos relacionados à história
            do acervo.
          </p>
        </div>
        {canCreate && (
          <Link href="/admin/agentes/novo" className={styles.primaryButton}>
            <AdminIcon name="plus" />
            Cadastrar agente
          </Link>
        )}
      </div>
      {deletingAgent && (
        <AgentDeleteDialog
          key={deletingAgent.id}
          agent={deletingAgent}
          onCancel={() => setDeletingAgent(null)}
          onRefresh={refreshAfterDeletion}
          onDeleted={() => {
            setDeletedName(deletingAgent.name);
            setDismissed(true);
            refreshAfterDeletion();
          }}
        />
      )}
      {deletedName && (
        <div className={styles.successNotice} role="status">
          <AdminIcon name="check" />
          <span>Agente “{deletedName}” excluído com sucesso.</span>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Fechar mensagem de exclusão"
            onClick={() => setDeletedName("")}
          >
            <AdminIcon name="close" />
          </button>
        </div>
      )}
      {(created || updated) && (
        <div className={styles.successNotice} role="status">
          <AdminIcon name="check" />
          <span>
            {updated
              ? "Agente atualizado com sucesso."
              : "Agente cadastrado com sucesso."}
          </span>
          <button
            className={styles.iconButton}
            aria-label="Fechar mensagem"
            onClick={() => setDismissed(true)}
          >
            <AdminIcon name="close" />
          </button>
        </div>
      )}
      <AgentStats agents={agents} loading={loading} failed={!!error} />
      <section className={ui.panel} aria-label="Gerenciar agentes">
        <div className={styles.panelHeading}>
          <div>
            <h2>Gerenciar agentes</h2>
            <p>Encontre e consulte os agentes cadastrados.</p>
          </div>
          <button
            className={styles.iconButton}
            aria-label="Atualizar agentes"
            title="Atualizar agentes"
            onClick={reload}
            disabled={loading}
          >
            <AdminIcon name="refresh" />
          </button>
        </div>
        <div className={`${styles.toolbar} ${ui.catalogToolbar}`}>
          <div
            className={styles.filters}
            role="group"
            aria-label="Filtrar por situação"
          >
            {filters.map((option) => (
              <button
                key={option.value}
                aria-pressed={filter === option.value}
                onClick={() => {
                  setFilter(option.value);
                  setPage(1);
                }}
              >
                {option.label}
                <span>{loading || error ? "—" : option.count}</span>
              </button>
            ))}
          </div>
          <div className={styles.search}>
            <AdminIcon name="search" />
            <input
              type="search"
              aria-label="Buscar agentes"
              placeholder="Buscar por nome ou nome alternativo…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
        <div className={styles.locationTypeFilter}>
          <label htmlFor="agent-type-filter">Tipo de agente</label>
          <select
            id="agent-type-filter"
            value={typeFilter}
            onChange={(event) => {
              setTypeFilter(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">Todos os tipos</option>
            {Object.entries(agentTypeLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {!loading && !error && (
          <div className={ui.summary}>
            <p>
              <strong>{filtered.length}</strong> agentes{" "}
              {query.trim() || filter !== "all" || typeFilter !== "all"
                ? "com os filtros selecionados"
                : "no cadastro"}
            </p>
            {(query.trim() || filter !== "all" || typeFilter !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                  setFilter("all");
                  setTypeFilter("all");
                }}
              >
                Limpar filtros
              </button>
            )}
          </div>
        )}
        {loading ? (
          <AgentLoading />
        ) : error ? (
          <AgentError message={error} onRetry={reload} />
        ) : !agents.length ? (
          <AgentEmpty canCreate={canCreate} />
        ) : !filtered.length ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <AdminIcon name="search" />
            </span>
            <h2>Nenhum agente encontrado</h2>
            <p>Tente outro termo ou ajuste os filtros de tipo e situação.</p>
            <button
              className={styles.secondaryButton}
              onClick={() => {
                setQuery("");
                setTypeFilter("all");
                setFilter("all");
                setPage(1);
              }}
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <AgentTable
            canReadAudit={props.viewer.features.includes("read:audit_events")}
            onDelete={
              props.viewer.features.includes("delete:agents")
                ? setDeletingAgent
                : undefined
            }
            canEdit={props.viewer.features.includes("update:agents")}
            items={items}
          />
        )}
        {!loading && !error && filtered.length > 0 && (
          <div className={styles.pagination}>
            <p aria-live="polite">
              Mostrando{" "}
              <strong>
                {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filtered.length)}
              </strong>{" "}
              de <strong>{filtered.length}</strong> agentes
            </p>
            <nav aria-label="Paginação de agentes">
              <button
                className={styles.iconButton}
                aria-label="Página anterior"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <AdminIcon name="back" />
              </button>
              <span>
                Página {currentPage} de {pages}
              </span>
              <button
                className={styles.iconButton}
                aria-label="Próxima página"
                disabled={currentPage === pages}
                onClick={() => setPage(currentPage + 1)}
              >
                <AdminIcon name="arrow" />
              </button>
            </nav>
          </div>
        )}
      </section>
    </AdminLayout>
  );
}
