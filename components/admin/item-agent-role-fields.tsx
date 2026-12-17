import { recordSearchTerms } from "lib/admin/option-search";
import RelationshipPicker from "./relationship-picker";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { AgentRecord } from "lib/admin/types";
import {
  type ItemAgentRoleRecord,
  roleLabels,
  attributionLabels,
} from "lib/admin/item-agent-roles";
import AgentPicker from "./agent-picker";
import AgentCreateDialog from "./agent-create-dialog";
import styles from "styles/admin.module.css";

export default function ItemAgentRoleFields({
  current,
  features,
  agents,
  agentsReady,
  documents,
  documentsReady,
  busy,
  uncertain,
  onCancel,
  onSave,
}: {
  current: ItemAgentRoleRecord | null;
  features: string[];
  agents: AgentRecord[];
  agentsReady: boolean;
  documents: { id: string; label: string }[];
  documentsReady: boolean;
  busy: boolean;
  uncertain: boolean;
  onCancel: () => void;
  onSave: (input: Record<string, unknown>) => void;
}) {
  const [documentTouched, setDocumentTouched] = useState(false);
  const [agentId, setAgentId] = useState(current?.agent_id ?? "");
  const [documentId, setDocumentId] = useState(
    current?.source_document_id ?? "",
  );
  const [created, setCreated] = useState<AgentRecord[]>([]);
  const [creating, setCreating] = useState<string | null>(null);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const disabled = busy || uncertain;
  const options = [
    ...agents,
    ...created.filter((agent) => !agents.some((row) => row.id === agent.id)),
  ];

  useEffect(() => {
    heading.current?.focus();
  }, []);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const data = new FormData(event.currentTarget);
    const start = String(data.get("start_year") ?? "").trim();
    const end = String(data.get("end_year") ?? "").trim();
    if (!agentId || (start && end && Number(start) > Number(end))) {
      setError(
        !agentId
          ? "Selecione ou cadastre o agente."
          : "O ano final deve ser maior ou igual ao inicial.",
      );
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    setError("");
    onSave({
      agent_id: agentId,
      role: data.get("role"),
      attribution_status: data.get("attribution_status"),
      start_year: start ? Number(start) : null,
      end_year: end ? Number(end) : null,
      date_description:
        String(data.get("date_description") ?? "").trim() || null,
      notes: String(data.get("notes") ?? "").trim() || null,
      ...(documentsReady || documentTouched
        ? { source_document_id: documentId || null }
        : {}),
    });
  }

  return (
    <>
      <form onSubmit={save} className={styles.identifierForm}>
        <h3 ref={heading} tabIndex={-1}>
          {current ? "Editar participação" : "Nova participação"}
        </h3>
        {error && (
          <p
            ref={errorRef}
            tabIndex={-1}
            role="alert"
            className={styles.errorNotice}
          >
            {error}
          </p>
        )}
        <fieldset disabled={disabled} className={styles.identifierFields}>
          <AgentPicker
            name="participation-agent"
            label="Agente *"
            hint="Pessoa ou instituição relacionada ao item. Pesquise ou cadastre um novo agente."
            value={agentId}
            agents={options.map((agent) => ({
              id: agent.id,
              searchTerms: recordSearchTerms(agent),
              label: agent.name,
            }))}
            disabled={disabled}
            canRead={features.includes("read:agents")}
            ready={agentsReady}
            canCreate={features.includes("create:agents")}
            hasCreatedSelection={created.some((agent) => agent.id === agentId)}
            onChange={setAgentId}
            onCreate={setCreating}
          />
          <div className={styles.field}>
            <label htmlFor="participation-role">Papel *</label>
            <select
              id="participation-role"
              name="role"
              required
              defaultValue={current?.role ?? ""}
            >
              <option value="" disabled>
                Selecione o papel
              </option>
              {Object.entries(roleLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label htmlFor="participation-attribution">Grau de certeza *</label>
            <select
              id="participation-attribution"
              name="attribution_status"
              required
              defaultValue={current?.attribution_status ?? ""}
              aria-describedby="participation-attribution-help"
            >
              <option value="" disabled>
                Selecione o grau de certeza
              </option>
              {Object.entries(attributionLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <p id="participation-attribution-help">
              Confirmada: há comprovação. Atribuída: há indícios. Incerta: a
              relação ainda precisa ser esclarecida.
            </p>
          </div>
          <div className={styles.field}>
            <label htmlFor="participation-start">Ano inicial (opcional)</label>
            <input
              id="participation-start"
              name="start_year"
              type="number"
              step="1"
              min="-2147483648"
              max="2147483647"
              defaultValue={current?.start_year ?? ""}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="participation-end">Ano final (opcional)</label>
            <input
              id="participation-end"
              name="end_year"
              type="number"
              step="1"
              min="-2147483648"
              max="2147483647"
              defaultValue={current?.end_year ?? ""}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="participation-date">
              Descrição do período (opcional)
            </label>
            <input
              id="participation-date"
              name="date_description"
              defaultValue={current?.date_description ?? ""}
              placeholder="Ex.: Primeira metade do século XX"
            />
          </div>
          <RelationshipPicker
            resource="documents"
            ready={documentsReady}
            onTouched={() => setDocumentTouched(true)}
            name="participation-document"
            label="Documento de fonte (opcional)"
            hint={
              documentsReady
                ? "Selecione o documento que sustenta a atribuição, quando houver."
                : "Consulta de documentos indisponível. O vínculo atual será mantido."
            }
            value={documentId}
            options={documents}
            disabled={disabled}
            onChange={setDocumentId}
            placeholder="Pesquisar documento por título…"
            emptyMessage="Nenhum documento encontrado."
          />
          <div className={styles.field}>
            <label htmlFor="participation-notes">
              Evidências e observações (opcional)
            </label>
            <textarea
              id="participation-notes"
              name="notes"
              rows={3}
              defaultValue={current?.notes ?? ""}
            />
          </div>
        </fieldset>
        <div className={styles.identifierActions}>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onCancel}
            disabled={busy}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className={styles.primaryButton}
            disabled={disabled}
          >
            {busy ? "Salvando…" : "Salvar participação"}
          </button>
        </div>
      </form>
      {creating !== null && (
        <AgentCreateDialog
          initialName={creating}
          contextLabel="participação"
          onClose={() => setCreating(null)}
          onSaved={(agent) => {
            setCreated((rows) => [...rows, agent]);
            setAgentId(agent.id);
            setCreating(null);
            requestAnimationFrame(() => heading.current?.focus());
          }}
        />
      )}
    </>
  );
}
