import { useRef, useState } from "react";
import AdminDialog from "./admin-dialog";
import {
  auditActionLabels,
  auditEntityLabels,
  auditFieldLabels,
  auditSubject,
  formatAuditDate,
  formatAuditValue,
  type AuditEventRecord,
} from "lib/admin/audit-events";
import styles from "styles/admin.module.css";

export default function AuditEventDetailsDialog({
  event,
  onClose,
}: {
  event: AuditEventRecord;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [showAll, setShowAll] = useState(false);
  const fields = [
    ...new Set([
      ...Object.keys(event.before_data ?? {}),
      ...Object.keys(event.after_data ?? {}),
    ]),
  ];
  const changed = fields.filter(
    (field) =>
      JSON.stringify(event.before_data?.[field]) !==
      JSON.stringify(event.after_data?.[field]),
  );
  const shown = showAll ? fields : changed;

  return (
    <AdminDialog
      titleId="audit-detail-title"
      initialFocus={closeRef}
      busy={false}
      onClose={onClose}
    >
      <div className={styles.deleteDialogBody}>
        <h2 id="audit-detail-title">
          {auditActionLabels[event.action] ?? event.action}
        </h2>
        <p>{auditSubject(event)}</p>
        <dl className={styles.itemDetails}>
          <div>
            <dt>Quando (horário de Fortaleza)</dt>
            <dd>{formatAuditDate(event.occurred_at)}</dd>
          </div>
          <div>
            <dt>Responsável</dt>
            <dd>
              {event.actor_type === "user"
                ? `Usuário · ${event.actor_user_id}`
                : event.actor_type === "migration"
                  ? "Migration"
                  : "Sistema"}
            </dd>
          </div>
          <div>
            <dt>Cadastro</dt>
            <dd>{auditEntityLabels[event.entity_type] ?? event.entity_type}</dd>
          </div>
          <div>
            <dt>Justificativa</dt>
            <dd>{event.reason || "Não informada"}</dd>
          </div>
        </dl>
        <section
          className={styles.auditChanges}
          aria-label="Comparação dos valores"
        >
          <h3>
            {event.before_data === null ? "Dados registrados" : "O que mudou"}
          </h3>
          <p>O histórico contém os campos selecionados para auditoria.</p>
          {fields.length > changed.length && (
            <label>
              <input
                type="checkbox"
                checked={showAll}
                onChange={(e) => setShowAll(e.target.checked)}
              />{" "}
              Mostrar também os campos sem alteração
            </label>
          )}
          {shown.length === 0 ? (
            <p>Nenhuma diferença nos campos registrados.</p>
          ) : (
            <div className={styles.tableWrapper}>
              <table className={styles.auditTable}>
                <thead>
                  <tr>
                    <th scope="col">Campo</th>
                    <th scope="col">Antes</th>
                    <th scope="col">Depois</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((field) => (
                    <tr key={field}>
                      <th scope="row">{auditFieldLabels[field] ?? field}</th>
                      <td>
                        {event.before_data === null
                          ? "Registro inexistente"
                          : formatAuditValue(field, event.before_data[field])}
                      </td>
                      <td>
                        {event.after_data === null
                          ? "Sem snapshot posterior"
                          : formatAuditValue(field, event.after_data[field])}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <details className={styles.auditChanges}>
          <summary>Referências do evento</summary>
          <dl className={styles.itemDetails}>
            <div>
              <dt>Evento</dt>
              <dd>{event.id}</dd>
            </div>
            <div>
              <dt>Registro afetado</dt>
              <dd>{event.entity_id}</dd>
            </div>
            <div>
              <dt>Requisição</dt>
              <dd>{event.request_id ?? "Não informada"}</dd>
            </div>
          </dl>
          <p>Eventos com a mesma requisição pertencem à mesma operação.</p>
        </details>
      </div>
      <div className={styles.deleteDialogFooter}>
        <button
          ref={closeRef}
          type="button"
          className={styles.secondaryButton}
          onClick={onClose}
        >
          Fechar
        </button>
      </div>
    </AdminDialog>
  );
}
