import { recordSearchTerms } from "lib/admin/option-search";
import { verifyEmbeddedAdminAction } from "lib/admin/client";
import RelationshipPicker from "./relationship-picker";
import { AdminFormSection } from "./editor-layout";
import ui from "styles/admin-editor.module.css";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState, type FormEvent } from "react";
import AgentPicker from "./agent-picker";
import AgentCreateDialog from "./agent-create-dialog";
import useEntryOptions from "hooks/use-entry-options";
import useLocations from "hooks/use-locations";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  exhibitionTypeLabels,
  entryResponseError,
  isExhibition,
  type ExhibitionView,
} from "lib/admin/exhibitions";
import styles from "styles/admin.module.css";

type AgentField = "organizer_agent_id" | "curator_agent_id";

export const editorSections = [
  {
    id: "exhibition-identity",
    title: "Proposta da exposição",
    description: "Identifique a mostra, o tipo e a proposta para o público.",
  },
  {
    id: "exhibition-planning",
    title: "Período e responsáveis",
    description: "Organize as datas previstas, o local e a equipe responsável.",
  },
  {
    id: "exhibition-access",
    title: "Consulta e observações",
    description:
      "Defina a consulta pública e registre as informações internas.",
  },
];

export default function ExhibitionForm({
  enhanced = false,
  item,
  features,
  initialName = "",
  onSaved,
  onCancel,
  onBusyChange,
}: {
  enhanced?: boolean;
  item?: ExhibitionView;
  features: string[];
  initialName?: string;
  onSaved?: (record: ExhibitionView) => void;
  onCancel?: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const router = useRouter();
  const lock = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const [locationTouched, setLocationTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [agents, setAgents] = useState({
    organizer_agent_id: item?.organizer_agent_id ?? "",
    curator_agent_id: item?.curator_agent_id ?? "",
  });
  const [creating, setCreating] = useState<{
    field: AgentField;
    name: string;
  } | null>(null);
  const [createdAgents, setCreatedAgents] = useState<
    { id: string; label: string }[]
  >([]);
  const [locationId, setLocationId] = useState(item?.location_id ?? "");
  const [startsOn, setStartsOn] = useState(item?.starts_on ?? "");
  const canReadAgents = features.includes("read:agents");
  const canReadLocations = features.includes("read:locations");
  const options = useEntryOptions(canReadAgents, false);
  const locations = useLocations(canReadLocations);
  const locationsReady =
    canReadLocations && !locations.loading && !locations.error;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "").trim();
    const data: Record<string, unknown> = {
      title: text("title"),
      exhibition_type: text("exhibition_type"),
      description: text("description") || null,
      internal_notes: text("internal_notes") || null,
      starts_on: text("starts_on") || null,
      ends_on: text("ends_on") || null,
      is_public: form.get("is_public") === "on",
    };
    for (const field of ["organizer_agent_id", "curator_agent_id"] as const) {
      if (
        options.agentsReady ||
        createdAgents.some((agent) => agent.id === agents[field])
      )
        data[field] = agents[field] || null;
    }
    if (locationsReady || locationTouched)
      data.location_id = locationId || null;
    lock.current = true;
    setSaving(true);
    onBusyChange?.(true);
    setError("");
    let sent = false;
    try {
      await (onSaved ? verifyEmbeddedAdminAction : verifyAdminSession)(
        AbortSignal.timeout(15000),
        item ? "update:exhibitions" : "create:exhibitions",
      );
      sent = true;
      const response = await fetch(
        item
          ? `/api/v1/exhibitions/${encodeURIComponent(item.id)}`
          : "/api/v1/exhibitions",
        {
          method: item ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (!response.ok) throw await entryResponseError(response);
      const saved: unknown = await response.json();
      if (!isExhibition(saved)) throw new Error();
      if (onSaved) onSaved(saved);
      else
        await router.push(
          `/admin/exposicoes?${item ? "atualizada" : "criada"}=${encodeURIComponent(saved.id)}`,
        );
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        void router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar o resultado. Consulte a listagem antes de tentar novamente.",
        );
      } else
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível verificar seu acesso. Tente novamente.",
        );
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      lock.current = false;
      setSaving(false);
      onBusyChange?.(false);
    }
  }

  return (
    <>
      <form
        className={`${styles.panel} ${enhanced ? ui.form : ""}`}
        onSubmit={submit}
      >
        <div className={enhanced ? ui.hiddenHeading : styles.panelHeading}>
          <h2>{item ? item.code : "Informações da exposição"}</h2>
        </div>
        <div className={enhanced ? ui.formBody : styles.formBody}>
          <p className={styles.requiredHint}>* Campos obrigatórios</p>
          {error && (
            <div
              className={styles.errorNotice}
              role="alert"
              tabIndex={-1}
              ref={errorRef}
            >
              {error}
            </div>
          )}
          {(options.error || locations.error) && (
            <p className={styles.errorNotice} role="alert">
              {options.error && (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={options.reload}
                >
                  Tentar carregar opções novamente
                </button>
              )}
              {options.error || locations.error} Os vínculos atuais serão
              preservados.
            </p>
          )}
          <fieldset
            className={`${styles.entryItemFields} ${styles.entryActionBody}`}
            disabled={saving || uncertain}
          >
            <AdminFormSection
              enhanced={enhanced}
              section={editorSections[0]}
              number={1}
            >
              <div className={styles.field}>
                <label htmlFor="exhibition-title">Título *</label>
                <input
                  id="exhibition-title"
                  name="title"
                  required
                  maxLength={255}
                  defaultValue={item?.title ?? initialName}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="exhibition-type">Tipo *</label>
                <select
                  id="exhibition-type"
                  name="exhibition_type"
                  required
                  defaultValue={item?.exhibition_type ?? ""}
                >
                  <option value="" disabled>
                    Selecione o tipo
                  </option>
                  {Object.entries(exhibitionTypeLabels).map(
                    ([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ),
                  )}
                </select>
              </div>
              <div className={styles.field}>
                <label htmlFor="exhibition-description">Descrição</label>
                <textarea
                  id="exhibition-description"
                  name="description"
                  rows={4}
                  maxLength={10000}
                  defaultValue={item?.description ?? ""}
                />
              </div>
            </AdminFormSection>
            <AdminFormSection
              enhanced={enhanced}
              section={editorSections[1]}
              number={2}
            >
              <div className={styles.field}>
                <label htmlFor="exhibition-start">
                  Início previsto{item?.status === "scheduled" ? " *" : ""}
                </label>
                <input
                  id="exhibition-start"
                  name="starts_on"
                  type="date"
                  required={item?.status === "scheduled"}
                  value={startsOn}
                  onChange={(event) => setStartsOn(event.target.value)}
                />
                <p>Necessário para agendar a exposição.</p>
              </div>
              <div className={styles.field}>
                <label htmlFor="exhibition-end">Término previsto</label>
                <input
                  id="exhibition-end"
                  name="ends_on"
                  type="date"
                  min={startsOn || undefined}
                  defaultValue={item?.ends_on ?? ""}
                />
              </div>
              {(
                [
                  ["organizer_agent_id", "Organizador"],
                  ["curator_agent_id", "Curador"],
                ] as const
              ).map(([field, label]) => (
                <AgentPicker
                  key={field}
                  name={field}
                  label={label}
                  hint="Pesquise um agente ou cadastre um novo nas sugestões. Opcional."
                  value={agents[field]}
                  agents={[...options.agents, ...createdAgents]}
                  disabled={saving || uncertain}
                  canRead={canReadAgents}
                  ready={options.agentsReady}
                  canCreate={features.includes("create:agents")}
                  hasCreatedSelection={createdAgents.some(
                    (agent) => agent.id === agents[field],
                  )}
                  onChange={(value) =>
                    setAgents((current) => ({ ...current, [field]: value }))
                  }
                  onCreate={(name) => setCreating({ field, name })}
                />
              ))}
              <RelationshipPicker
                resource="locations"
                ready={locationsReady}
                onTouched={() => setLocationTouched(true)}
                name="exhibition-location"
                label="Localização"
                hint={
                  canReadLocations
                    ? "Pesquise uma localização ativa. Opcional."
                    : "Sem permissão para consultar localizações. O vínculo atual será preservado."
                }
                value={locationId}
                options={locations.locations
                  .filter((location) => location.is_active)
                  .map((location) => ({
                    id: location.id,
                    searchTerms: recordSearchTerms(location),
                    label: `${location.code} · ${location.name}`,
                  }))}
                disabled={saving || uncertain}
                onChange={setLocationId}
                placeholder="Pesquisar localização…"
                emptyMessage="Nenhuma localização encontrada."
              />
            </AdminFormSection>
            <AdminFormSection
              enhanced={enhanced}
              section={editorSections[2]}
              number={3}
            >
              <div className={styles.statusField}>
                <div>
                  <label htmlFor="exhibition-public">
                    Permitir consulta pública
                  </label>
                  <p id="exhibition-public-hint">
                    Rascunhos e exposições canceladas não aparecem na consulta
                    pública. As observações internas nunca são divulgadas.
                  </p>
                </div>
                <input
                  id="exhibition-public"
                  name="is_public"
                  type="checkbox"
                  className={styles.switch}
                  aria-describedby="exhibition-public-hint"
                  defaultChecked={item?.is_public ?? false}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="exhibition-notes">Observações internas</label>
                <textarea
                  id="exhibition-notes"
                  name="internal_notes"
                  rows={4}
                  maxLength={10000}
                  defaultValue={item?.internal_notes ?? ""}
                />
              </div>
            </AdminFormSection>
          </fieldset>
        </div>
        <div className={styles.formFooter}>
          {onCancel ? (
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={saving}
              onClick={onCancel}
            >
              Cancelar
            </button>
          ) : saving ? (
            <button type="button" className={styles.secondaryButton} disabled>
              Voltar
            </button>
          ) : (
            <Link href="/admin/exposicoes" className={styles.secondaryButton}>
              {uncertain ? "Consultar exposições" : "Voltar"}
            </Link>
          )}
          <button
            className={styles.primaryButton}
            type="submit"
            disabled={saving || uncertain}
          >
            {saving
              ? "Salvando…"
              : item
                ? "Salvar alterações"
                : "Salvar rascunho"}
          </button>
        </div>
      </form>
      {creating && (
        <AgentCreateDialog
          contextLabel="exposição"
          initialName={creating.name}
          onClose={() => setCreating(null)}
          onSaved={(agent) => {
            setCreatedAgents((current) => [
              ...current,
              {
                id: agent.id,
                searchTerms: recordSearchTerms(agent),
                label: agent.name,
              },
            ]);
            setAgents((current) => ({
              ...current,
              [creating.field]: agent.id,
            }));
            setCreating(null);
          }}
        />
      )}
    </>
  );
}
