import ui from "styles/admin-editor.module.css";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState, type FormEvent } from "react";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  agentTextFields,
  agentTypeLabels,
  createAgentDraft,
  validateAgentDraft,
  agentPayload,
  isAgentRecord,
  type AgentTextField,
} from "lib/admin/agents";
import type { AgentRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export const editorSections = [
  {
    id: "agent-identification",
    title: "Identificação",
    description: "Defina o tipo de agente e as formas conhecidas do nome.",
  },
  {
    id: "agent-history",
    title: "História e datas",
    description:
      "Registre a trajetória e as datas conhecidas, incluindo aproximações.",
  },
  {
    id: "agent-contact",
    title: "Contato",
    description: "Reúna os canais de contato disponíveis para a equipe.",
  },
  {
    id: "agent-internal",
    title: "Uso interno",
    description:
      "Acrescente observações e confira a disponibilidade deste cadastro.",
  },
];

export default function AgentForm({
  enhanced = false,
  agent,
  initialName = "",
  onSaved,
  onCancel,
  onBusyChange,
}: {
  enhanced?: boolean;
  agent?: AgentRecord;
  initialName?: string;
  onSaved?: (agent: AgentRecord) => void;
  onCancel?: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const editing = !!agent;
  const router = useRouter();
  const [draft, setDraft] = useState(() => ({
    ...createAgentDraft(agent),
    name: agent?.name ?? initialName,
  }));
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Partial<Record<AgentTextField, string>>>(
    {},
  );
  const lock = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    const validation = validateAgentDraft(draft);
    setErrors(validation);
    setError("");
    const first = agentTextFields.find((field) => validation[field.name]);
    if (first) {
      document.getElementById(`agent-${first.name}`)?.focus();
      return;
    }
    lock.current = true;
    setSaving(true);
    onBusyChange?.(true);
    let sent = false;
    try {
      const viewer = await verifyAdminSession(
        AbortSignal.timeout(15000),
        onSaved ? undefined : editing ? "update:agents" : "create:agents",
      );
      if (onSaved && !viewer.features.includes("create:agents")) {
        throw new AdminRequestError(
          "Você não tem permissão para cadastrar agentes.",
          403,
        );
      }
      sent = true;
      const response = await fetch(
        agent
          ? `/api/v1/agents/${encodeURIComponent(agent.id)}`
          : "/api/v1/agents",
        {
          method: editing ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(agentPayload(draft)),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (response.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (response.status === 403)
        throw new AdminRequestError(
          editing
            ? "Você não tem permissão para atualizar agentes."
            : "Você não tem permissão para cadastrar agentes.",
          403,
        );
      if (response.status === 404)
        throw new AdminRequestError(
          "Este agente não está mais disponível. Volte à listagem para consultar os agentes existentes.",
          404,
        );
      if (!response.ok) {
        if (response.status >= 500) throw new Error();
        const body = await response.json().catch(() => null);
        throw new AdminRequestError(
          body?.message ||
            "Não foi possível salvar. Revise os dados e tente novamente.",
          response.status,
        );
      }
      const item: unknown = await response.json();
      if (!isAgentRecord(item)) throw new Error();
      if (onSaved) {
        onSaved(item);
        return;
      }
      await router.push(
        `/admin/agentes?${editing ? "atualizado" : "criado"}=${encodeURIComponent(item.id)}`,
      );
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          editing
            ? "Não foi possível confirmar a atualização. Consulte o agente na listagem para verificar se as alterações foram salvas."
            : "Não foi possível confirmar o cadastro. Consulte a listagem antes de tentar novamente para evitar um agente duplicado.",
        );
      } else
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível verificar seu acesso. Confira sua conexão e tente novamente.",
        );
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      lock.current = false;
      setSaving(false);
      onBusyChange?.(false);
    }
  }

  const typeField = (
    <div className={styles.field}>
      <label htmlFor="agent-type">Tipo de agente</label>
      <select
        id="agent-type"
        value={draft.agent_type}
        disabled={saving || uncertain}
        onChange={(event) =>
          setDraft((current) => ({
            ...current,
            agent_type: event.target.value as AgentRecord["agent_type"],
          }))
        }
      >
        {Object.entries(agentTypeLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );
  const statusField = (!onSaved || editing) && (
    <div className={styles.statusField}>
      <div>
        <label htmlFor="agent-active">Agente ativo</label>
        <p>
          Indica a disponibilidade do cadastro para uso no acervo,
          independentemente das datas de vida ou atividade.
        </p>
      </div>
      <input
        id="agent-active"
        className={styles.switch}
        type="checkbox"
        role="switch"
        checked={draft.is_active}
        disabled={saving || uncertain}
        onChange={(event) =>
          setDraft((current) => ({
            ...current,
            is_active: event.target.checked,
          }))
        }
      />
    </div>
  );
  return (
    <form
      className={`${styles.panel} ${enhanced ? ui.form : ""}`}
      onSubmit={submit}
      noValidate
      aria-busy={saving}
    >
      <div className={enhanced ? ui.hiddenHeading : styles.panelHeading}>
        <div>
          <h2>Informações do agente</h2>
          <p>Identificação, história e contato em um único registro.</p>
        </div>
        <span className={styles.formStep}>
          {editing ? "EDIÇÃO" : "CADASTRO"}
        </span>
      </div>
      <div className={enhanced ? ui.formBody : styles.formBody}>
        <p className={styles.requiredHint}>
          O nome principal é obrigatório. Preencha os demais campos conforme as
          informações disponíveis.
        </p>
        {error && (
          <div
            ref={errorRef}
            className={styles.errorNotice}
            role="alert"
            tabIndex={-1}
          >
            <AdminIcon name="info" />
            <div>
              {error}
              {uncertain && (
                <Link href="/admin/agentes">Consultar agentes</Link>
              )}
            </div>
          </div>
        )}
        {!enhanced && typeField}
        {["Identificação", "História e datas", "Contato", "Uso interno"].map(
          (group, index) => (
            <fieldset
              key={group}
              className={enhanced ? ui.section : styles.agentFieldset}
              id={enhanced ? editorSections[index].id : undefined}
              tabIndex={enhanced ? -1 : undefined}
              disabled={saving || uncertain}
            >
              <legend>
                {enhanced && <span>{String(index + 1).padStart(2, "0")}</span>}
                {group}
              </legend>
              {enhanced && (
                <p className={ui.description}>
                  {editorSections[index].description}
                </p>
              )}
              {enhanced && index === 0 && typeField}
              {agentTextFields
                .filter((field) => field.group === group)
                .map((field) => {
                  const common = {
                    id: `agent-${field.name}`,
                    name: field.name,
                    value: draft[field.name],
                    onChange: (
                      event: React.ChangeEvent<
                        HTMLInputElement | HTMLTextAreaElement
                      >,
                    ) => {
                      setDraft((current) => ({
                        ...current,
                        [field.name]: event.target.value,
                      }));
                      setErrors((current) => ({
                        ...current,
                        [field.name]: undefined,
                      }));
                    },
                    maxLength: "max" in field ? field.max : undefined,
                    required: field.name === "name",
                    "aria-invalid": !!errors[field.name],
                    "aria-describedby": `agent-${field.name}-hint`,
                  };
                  return (
                    <div className={styles.field} key={field.name}>
                      <label htmlFor={common.id}>
                        {field.label}
                        {field.name === "name" && <span> *</span>}
                      </label>
                      {"multiline" in field ? (
                        <textarea
                          {...common}
                          rows={field.name === "biography" ? 6 : 3}
                        />
                      ) : (
                        <input
                          {...common}
                          type={"type" in field ? field.type : "text"}
                          step={
                            "type" in field && field.type === "number"
                              ? 1
                              : undefined
                          }
                        />
                      )}
                      <p
                        id={`agent-${field.name}-hint`}
                        className={
                          errors[field.name] ? styles.fieldError : undefined
                        }
                      >
                        {errors[field.name] ||
                          ("hint" in field
                            ? field.hint
                            : "max" in field
                              ? `Até ${field.max.toLocaleString("pt-BR")} caracteres.`
                              : "Opcional. Use um ano inteiro; anos negativos representam datas anteriores à era comum.")}
                      </p>
                    </div>
                  );
                })}
              {enhanced && index === 3 && statusField}
            </fieldset>
          ),
        )}
        {!enhanced && statusField}
      </div>
      <div className={styles.formFooter}>
        {saving ? (
          <button type="button" className={styles.secondaryButton} disabled>
            Cancelar
          </button>
        ) : onCancel ? (
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onCancel}
          >
            Cancelar
          </button>
        ) : (
          <Link href="/admin/agentes" className={styles.secondaryButton}>
            Cancelar
          </Link>
        )}
        <button
          type="submit"
          className={styles.primaryButton}
          disabled={saving || uncertain}
        >
          {saving ? (
            <>
              <span className={styles.spinner} />
              Salvando…
            </>
          ) : (
            <>
              <AdminIcon name={editing ? "check" : "plus"} />
              {editing ? "Salvar alterações" : "Cadastrar agente"}
            </>
          )}
        </button>
      </div>
    </form>
  );
}
