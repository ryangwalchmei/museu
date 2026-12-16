import ui from "styles/admin-list-refresh.module.css";
import audit from "styles/admin-audit.module.css";
import AuditEventActor from "components/admin/audit-event-actor";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import AdminLayout from "components/admin/admin-layout";
import AuditEventDetailsDialog from "components/admin/audit-event-details-dialog";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  auditActionLabels,
  auditEntityLabels,
  auditSubject,
  formatAuditDate,
  type AuditEventRecord,
} from "lib/admin/audit-events";
import type { AdminPageProps } from "lib/admin/types";
import requireAdmin from "lib/require-admin";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("read:audit_events");
const PAGE_SIZE = 20;
const FILTER_FIELDS = [
  "entity_type",
  "action",
  "entity_id",
  "actor_user_id",
  "request_id",
  "actor_username",
  "start_date",
  "end_date",
];

function queryFromRoute(query: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const field of FILTER_FIELDS) {
    const value = query[field];
    if (typeof value === "string" && value) params.set(field, value);
  }
  return params.toString();
}

export default function AuditPage(props: AdminPageProps) {
  const router = useRouter();
  const query = queryFromRoute(router.query);
  return <AuditHistory key={query} {...props} query={query} />;
}

function AuditHistory(props: AdminPageProps & { query: string }) {
  const { replace } = useRouter();
  const query = props.query;
  const filters = new URLSearchParams(query);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [events, setEvents] = useState<AuditEventRecord[]>([]);
  const [loading, setLoading] = useState(props.allowed);
  const [error, setError] = useState("");
  const [filterError, setFilterError] = useState("");
  const [selected, setSelected] = useState<AuditEventRecord | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!props.allowed) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    async function load() {
      try {
        await verifyAdminSession(signal, "read:audit_events");
        const response = await fetch(
          `/api/v1/audit_events?${query}&limit=${PAGE_SIZE + 1}&offset=${page * PAGE_SIZE}`,
          {
            credentials: "same-origin",
            cache: "no-store",
            signal,
          },
        );
        if (response.status === 401)
          throw new AdminRequestError("Sua sessão expirou.", 401);
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new AdminRequestError(
            body?.message || "Não foi possível consultar a auditoria.",
            response.status,
          );
        }
        const data: unknown = await response.json();
        if (
          !Array.isArray(data) ||
          !data.every(
            (event) =>
              event &&
              typeof event.id === "string" &&
              typeof event.occurred_at === "string" &&
              typeof event.action === "string",
          )
        )
          throw new Error();
        if (!controller.signal.aborted) setEvents(data);
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure instanceof AdminRequestError && failure.status === 401) {
          await replace("/auth/login");
          return;
        }
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível carregar o histórico. Confira sua conexão e tente novamente.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [props.allowed, query, page, revision, replace]);

  function reload(nextPage = page) {
    setLoading(true);
    setError("");
    setEvents([]);
    setPage(nextPage);
    setRevision((value) => value + 1);
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    for (const field of FILTER_FIELDS) {
      const value = String(data.get(field) || "").trim();
      if (!value) continue;
      if (
        field.endsWith("_id") &&
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          value,
        )
      ) {
        setFilterError(
          "Informe um UUID válido nos filtros de registro, usuário ou requisição.",
        );
        requestAnimationFrame(() => errorRef.current?.focus());
        return;
      }
      params.set(field, value);
    }
    setFilterError("");
    void replace(
      { pathname: "/admin/auditoria", query: Object.fromEntries(params) },
      undefined,
      { shallow: true },
    );
    reload(0);
  }

  return (
    <AdminLayout {...props} title="Auditoria" section="audit_events">
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>HISTÓRICO DE ALTERAÇÕES</p>
          <h1>Auditoria</h1>
          <p>Consulte quem alterou os registros, quando e o que mudou.</p>
        </div>
        <button
          type="button"
          className={styles.secondaryButton}
          disabled={loading}
          onClick={() => reload()}
        >
          Atualizar histórico
        </button>
      </div>
      <section className={ui.panel} aria-label="Histórico de auditoria">
        <form
          key={query}
          ref={formRef}
          className={audit.filters}
          onSubmit={applyFilters}
        >
          <div className={audit.heading}>
            <h2>Encontre uma alteração</h2>
            <p>
              Combine cadastro, operação, responsável e período para localizar o
              histórico que precisa consultar.
            </p>
          </div>
          <div className={styles.field}>
            <label htmlFor="audit-entity">Cadastro</label>
            <select
              id="audit-entity"
              name="entity_type"
              defaultValue={filters.get("entity_type") ?? ""}
            >
              <option value="">Todos</option>
              {Object.entries(auditEntityLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="audit-action">Operação</label>
            <select
              id="audit-action"
              name="action"
              defaultValue={filters.get("action") ?? ""}
            >
              <option value="">Todas</option>
              {Object.entries(auditActionLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="audit-username">Username do responsável</label>
            <input
              id="audit-username"
              name="actor_username"
              defaultValue={filters.get("actor_username") ?? ""}
              placeholder="Buscar pelo username atual"
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="audit-start">De (horário de Fortaleza)</label>
            <input
              id="audit-start"
              name="start_date"
              type="date"
              defaultValue={filters.get("start_date") ?? ""}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="audit-end">Até (inclusive)</label>
            <input
              id="audit-end"
              name="end_date"
              type="date"
              defaultValue={filters.get("end_date") ?? ""}
            />
          </div>
          <details className={audit.advanced}>
            <summary>Filtros por registro, usuário ou requisição</summary>
            <div className={styles.auditFilterIds}>
              <div className={styles.field}>
                <label htmlFor="audit-record">ID do registro</label>
                <input
                  id="audit-record"
                  name="entity_id"
                  defaultValue={filters.get("entity_id") ?? ""}
                  placeholder="UUID do registro afetado"
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="audit-actor">ID do usuário</label>
                <input
                  id="audit-actor"
                  name="actor_user_id"
                  defaultValue={filters.get("actor_user_id") ?? ""}
                  placeholder="UUID do responsável"
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="audit-request">ID da requisição</label>
                <input
                  id="audit-request"
                  name="request_id"
                  defaultValue={filters.get("request_id") ?? ""}
                  placeholder="UUID da operação"
                />
              </div>
            </div>
          </details>
          <div className={audit.actions}>
            <button
              type="submit"
              className={styles.primaryButton}
              disabled={loading}
            >
              Aplicar filtros
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={loading}
              onClick={() => {
                formRef.current?.reset();
                void replace("/admin/auditoria", undefined, { shallow: true });
                setFilterError("");
                reload(0);
              }}
            >
              Limpar filtros
            </button>
          </div>
          {filterError && (
            <p
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className={styles.errorNotice}
            >
              {filterError}
            </p>
          )}
        </form>
        {!loading && !error && (
          <div className={ui.summary}>
            <p>
              <strong>{Math.min(events.length, PAGE_SIZE)}</strong>{" "}
              {events.length === 1
                ? "evento nesta página"
                : "eventos nesta página"}
            </p>
            <span>
              {filters.size
                ? `${filters.size} filtro(s) aplicado(s)`
                : "Todos os cadastros e operações"}
            </span>
          </div>
        )}
        {loading ? (
          <p role="status" className={styles.loading}>
            Carregando histórico…
          </p>
        ) : error ? (
          <div className={styles.empty} role="alert">
            <p>{error}</p>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={() => reload()}
            >
              Tentar novamente
            </button>
          </div>
        ) : events.length === 0 ? (
          <div className={styles.empty}>
            <h2>Nenhum evento encontrado</h2>
            <p>
              {query
                ? "Revise os filtros para ampliar a consulta."
                : "As novas operações dos módulos integrados aparecerão aqui."}
            </p>
          </div>
        ) : (
          <ul className={audit.events}>
            {events.slice(0, PAGE_SIZE).map((event) => (
              <li key={event.id}>
                <div>
                  <strong>
                    {auditActionLabels[event.action] ?? event.action} ·{" "}
                    {auditSubject(event)}
                  </strong>
                  <p>
                    {auditEntityLabels[event.entity_type] ?? event.entity_type}{" "}
                    · {formatAuditDate(event.occurred_at)}
                  </p>
                  <p>
                    <AuditEventActor event={event} />
                  </p>
                  {event.reason && <p>Justificativa: {event.reason}</p>}
                </div>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  aria-label={`Consultar evento ${event.id}`}
                  onClick={() => setSelected(event)}
                >
                  Consultar
                </button>
              </li>
            ))}
          </ul>
        )}
        <nav
          className={styles.auditPagination}
          aria-label="Paginação da auditoria"
        >
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={loading || page === 0}
            onClick={() => reload(page - 1)}
          >
            Anterior
          </button>
          <span aria-live="polite">Página {page + 1}</span>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={loading || !!error || events.length <= PAGE_SIZE}
            onClick={() => reload(page + 1)}
          >
            Próxima
          </button>
        </nav>
      </section>
      {selected && (
        <AuditEventDetailsDialog
          key={selected.id}
          event={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </AdminLayout>
  );
}
