import { recordSearchTerms } from "lib/admin/option-search";
import RelationshipPicker from "./relationship-picker";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import { entryResponseError } from "lib/admin/entry-records";
import {
  isItemMovement,
  movementActionLabels,
  movementDateInput,
  type ItemMovementView,
  type MovementAction,
} from "lib/admin/item-movements";
import type { LocationRecord } from "lib/admin/types";
import styles from "styles/admin.module.css";

type Option = { id: string; label: string };

export default function ItemMovementForm({
  itemId,
  action,
  movement,
  current,
  locations,
  canReadLocations,
  agents,
  documents,
  agentsReady,
  documentsReady,
  onBusyChange,
  onCancel,
  onSaved,
}: {
  itemId: string;
  action: MovementAction;
  movement?: ItemMovementView;
  current?: ItemMovementView;
  locations: LocationRecord[];
  canReadLocations: boolean;
  agents: Option[];
  documents: Option[];
  agentsReady: boolean;
  documentsReady: boolean;
  onBusyChange: (busy: boolean) => void;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const router = useRouter();
  const [documentTouched, setDocumentTouched] = useState(false);
  const [agentTouched, setAgentTouched] = useState(false);
  const [destination, setDestination] = useState(
    movement?.to_location_id ?? "",
  );
  const [agentId, setAgentId] = useState(movement?.performed_by_agent_id ?? "");
  const [documentId, setDocumentId] = useState(movement?.document_id ?? "");
  const [initialDate] = useState(() =>
    movementDateInput(movement?.moved_at ?? new Date().toISOString()),
  );
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const lock = useRef(false);
  const origin =
    action === "create" ? current?.to_location_id : movement?.from_location_id;
  const locationName = (id: string | null | undefined) =>
    id
      ? (locations.find((place) => place.id === id)?.name ??
        "Local vinculado (consulta indisponível)")
      : "Sem localização anterior registrada";
  const candidates = locations.filter(
    (place) =>
      (place.is_active || place.id === movement?.to_location_id) &&
      place.id !== origin,
  );

  useEffect(() => {
    heading.current?.focus();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    const data = new FormData(event.currentTarget);
    const input: Record<string, unknown> = {};
    if (action === "void")
      input.reason = String(data.get("justification") ?? "").trim();
    else {
      if (!destination) {
        setError("Selecione o destino nas sugestões.");
        requestAnimationFrame(() => errorRef.current?.focus());
        return;
      }
      const date = String(data.get("moved_at") ?? "");
      const timestamp = new Date(
        `${date.length === 16 ? date + ":00" : date}-03:00`,
      );
      if (
        !Number.isFinite(timestamp.getTime()) ||
        timestamp.getTime() > Date.now()
      ) {
        setError(
          "Informe quando o movimento ocorreu, sem usar uma data futura.",
        );
        requestAnimationFrame(() => errorRef.current?.focus());
        return;
      }
      input.to_location_id = destination;
      input.moved_at =
        movement && movementDateInput(timestamp.toISOString()) === initialDate
          ? movement.moved_at
          : timestamp.toISOString();
      input.reason = String(data.get("reason") ?? "").trim();
      input.notes = String(data.get("notes") ?? "").trim() || null;
      if (agentsReady || agentTouched)
        input.performed_by_agent_id = agentId || null;
      if (documentsReady || documentTouched)
        input.document_id = documentId || null;
      if (action === "create") input.item_id = itemId;
      else input.justification = String(data.get("justification") ?? "").trim();
    }
    lock.current = true;
    setSaving(true);
    onBusyChange(true);
    setError("");
    let sent = false;
    try {
      await verifyAdminSession(
        AbortSignal.timeout(15000),
        `${action}:item_movements`,
      );
      sent = true;
      const path =
        action === "create"
          ? "/api/v1/item_movements"
          : `/api/v1/item_movements/${encodeURIComponent(movement!.id)}/${action}`;
      const response = await fetch(path, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw await entryResponseError(response);
      if (!isItemMovement(await response.json()))
        throw new Error("Resposta inválida.");
      onSaved();
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        void router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar o resultado. Volte ao histórico e atualize a consulta antes de repetir a operação.",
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
      onBusyChange(false);
    }
  }

  return (
    <form
      className={styles.entryItemEditor}
      onSubmit={submit}
      aria-busy={saving}
    >
      <h4 ref={heading} tabIndex={-1}>
        {action === "create" && !current
          ? "Registrar localização inicial"
          : movementActionLabels[action]}
      </h4>
      {error && (
        <p
          ref={errorRef}
          tabIndex={-1}
          role="alert"
          className={styles.fieldError}
        >
          {error}
        </p>
      )}
      <fieldset
        className={styles.entryItemFields}
        disabled={saving || uncertain}
      >
        {action === "void" ? (
          <p>
            Este registro ficará no histórico como invalidado. A localização
            voltará a ser:{" "}
            <strong>{locationName(movement?.from_location_id)}</strong>. Se o
            item foi transferido de fato, registre uma nova movimentação.
          </p>
        ) : (
          <>
            <p>
              Origem: <strong>{locationName(origin)}</strong>
            </p>
            {action === "supersede" && (
              <p>
                A retificação preserva o registro original e precisa manter a
                continuidade dos movimentos posteriores.
              </p>
            )}
            <RelationshipPicker
              resource="locations"
              ready={canReadLocations}
              name="movement-destination"
              placeholder="Pesquisar por nome ou código…"
              emptyMessage="Nenhum local disponível para este destino."
              label="Destino *"
              hint={
                canReadLocations
                  ? "Pesquise pelo nome ou código do local de destino."
                  : "Sem acesso à consulta de locais. O destino registrado será preservado."
              }
              value={destination}
              options={candidates.map((place) => ({
                id: place.id,
                searchTerms: recordSearchTerms(place),
                label: `${place.name} · ${place.code}`,
              }))}
              disabled={saving || uncertain}
              onChange={setDestination}
            />
            <div className={styles.field}>
              <label htmlFor="movement-date">Data e hora do movimento *</label>
              <input
                id="movement-date"
                name="moved_at"
                type="datetime-local"
                step="1"
                required
                defaultValue={initialDate}
              />
              <p>
                Horário de Brasília (UTC−3). Registre somente movimentos já
                realizados.
              </p>
            </div>
            <div className={styles.field}>
              <label htmlFor="movement-reason">Motivo do movimento *</label>
              <textarea
                id="movement-reason"
                name="reason"
                rows={2}
                maxLength={2000}
                required
                defaultValue={movement?.reason ?? ""}
              />
            </div>
            <RelationshipPicker
              resource="agents"
              ready={agentsReady}
              onTouched={() => setAgentTouched(true)}
              name="movement-performer"
              placeholder="Pesquisar agente por nome…"
              emptyMessage="Nenhum agente encontrado."
              label="Quem realizou a movimentação"
              hint={
                agentsReady
                  ? "Opcional. Selecione a pessoa ou instituição responsável pela execução."
                  : "Consulta de agentes indisponível. Um vínculo existente será preservado."
              }
              value={agentId}
              options={agents}
              disabled={saving || uncertain}
              onChange={setAgentId}
            />
            <RelationshipPicker
              resource="documents"
              ready={documentsReady}
              onTouched={() => setDocumentTouched(true)}
              name="movement-document"
              placeholder="Pesquisar documento por título…"
              emptyMessage="Nenhum documento encontrado."
              label="Documento comprobatório"
              hint={
                documentsReady
                  ? "Opcional. Selecione um documento já cadastrado."
                  : "Consulta de documentos indisponível. Um vínculo existente será preservado."
              }
              value={documentId}
              options={documents}
              disabled={saving || uncertain}
              onChange={setDocumentId}
            />
            <div className={styles.field}>
              <label htmlFor="movement-notes">Observações</label>
              <textarea
                id="movement-notes"
                name="notes"
                rows={3}
                maxLength={10000}
                defaultValue={movement?.notes ?? ""}
              />
            </div>
            <p>
              Seu usuário será registrado como responsável pela autorização.
            </p>
          </>
        )}
        {action !== "create" && (
          <div className={styles.field}>
            <label htmlFor="movement-justification">
              Justificativa da{" "}
              {action === "void" ? "invalidação" : "retificação"} *
            </label>
            <textarea
              id="movement-justification"
              name="justification"
              rows={3}
              maxLength={2000}
              required
            />
          </div>
        )}
      </fieldset>
      <div className={styles.entryItemActions}>
        <button
          type="button"
          className={styles.secondaryButton}
          disabled={saving}
          onClick={onCancel}
        >
          Voltar ao histórico
        </button>
        <button
          type="submit"
          className={
            action === "void" ? styles.dangerButton : styles.primaryButton
          }
          disabled={saving || uncertain}
        >
          {saving ? "Salvando…" : movementActionLabels[action]}
        </button>
      </div>
    </form>
  );
}
