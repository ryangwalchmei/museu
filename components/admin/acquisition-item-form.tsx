import { recordSearchTerms } from "lib/admin/option-search";
import AcquisitionEntryPicker from "./acquisition-entry-picker";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import { entryResponseError } from "lib/admin/entry-records";
import {
  acquisitionItemActionLabels,
  isAcquisitionItem,
  type AcquisitionItemView,
  type AcquisitionItemAction,
  type AcquisitionItemOption,
} from "lib/admin/acquisition-items";
import useAcquisitionEntryOptions from "hooks/use-acquisition-entry-options";
import EntryItemPicker from "./entry-item-picker";
import CollectionItemCreateDialog from "./collection-item-create-dialog";
import styles from "styles/admin.module.css";

export default function AcquisitionItemForm({
  acquisitionId,
  action,
  item,
  options,
  features,
  onCancel,
  onSaved,
  onBusyChange,
}: {
  acquisitionId: string;
  action: AcquisitionItemAction;
  item?: AcquisitionItemView;
  options: AcquisitionItemOption[];
  features: string[];
  onCancel: () => void;
  onSaved: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const router = useRouter();
  const [itemId, setItemId] = useState(item?.item_id ?? "");
  const [entryTouched, setEntryTouched] = useState(false);
  const [entryId, setEntryId] = useState(item?.entry_item_id ?? "");
  const [created, setCreated] = useState<AcquisitionItemOption[]>([]);
  const [createTitle, setCreateTitle] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const entries = useAcquisitionEntryOptions(
    itemId,
    action !== "void" && features.includes("read:entry_items"),
    features.includes("read:entry_records"),
  );
  useEffect(() => {
    heading.current?.focus();
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    if (action === "create" && !itemId) {
      setError("Selecione um item nas sugestões.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    const data = new FormData(event.currentTarget);
    const input: Record<string, unknown> =
      action === "void"
        ? { reason: String(data.get("reason") ?? "").trim() }
        : {
            accessioned_on: String(data.get("accessioned_on") ?? "") || null,
            notes: String(data.get("notes") ?? "").trim() || null,
          };
    if (action === "create") {
      input.acquisition_id = acquisitionId;
      input.item_id = itemId;
    }
    if (action !== "void" && (entries.ready || entryTouched))
      input.entry_item_id = entryId || null;
    lock.current = true;
    setSaving(true);
    onBusyChange(true);
    setError("");
    let sent = false;
    try {
      await verifyAdminSession(
        AbortSignal.timeout(15000),
        `${action}:acquisition_items`,
      );
      sent = true;
      const path =
        action === "create"
          ? "/api/v1/acquisition_items"
          : `/api/v1/acquisition_items/${encodeURIComponent(item!.id)}${action === "void" ? "/void" : ""}`;
      const response = await fetch(path, {
        method: action === "update" ? "PATCH" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw await entryResponseError(response);
      if (!isAcquisitionItem(await response.json())) throw new Error();
      onSaved();
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        void router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar o resultado. Volte aos itens e atualize a consulta antes de repetir a operação.",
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
    <>
      <form
        className={styles.entryItemEditor}
        onSubmit={submit}
        aria-busy={saving}
      >
        <h4 ref={heading} tabIndex={-1}>
          {acquisitionItemActionLabels[action]}
        </h4>
        {notice && <p role="status">{notice}</p>}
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
          {action === "create" && (
            <EntryItemPicker
              searchItemIdentifiers={features.includes("read:item_identifiers")}
              name="acquisition-catalog-item"
              label="Item do acervo *"
              hint="Selecione um item ainda não incorporado ou cadastre um novo item."
              value={itemId}
              options={[...options, ...created].map((option) => ({
                id: option.id,
                searchTerms: recordSearchTerms(option),
                label: `${option.title} · ${option.record_code}`,
              }))}
              disabled={saving || uncertain}
              onChange={(id) => {
                setItemId(id);
                setEntryId("");
                setEntryTouched(false);
              }}
              onCreate={
                features.includes("create:collection_items")
                  ? setCreateTitle
                  : undefined
              }
            />
          )}
          {action !== "void" ? (
            <>
              <AcquisitionEntryPicker
                key={itemId}
                itemId={itemId}
                features={features}
                ready={entries.ready}
                onTouched={() => setEntryTouched(true)}
                name="acquisition-entry-item"
                label="Vínculo de entrada"
                hint={
                  features.includes("read:entry_items")
                    ? "Opcional. Escolha a entrada correspondente ao recebimento deste item. Ela deve estar recebida antes da aprovação."
                    : "Você não tem permissão para consultar os vínculos de entrada. O vínculo atual será preservado."
                }
                value={entryId}
                options={entries.items.map((entry) => ({
                  id: entry.id,
                  searchTerms: recordSearchTerms(entry),
                  label: entry.label,
                }))}
                disabled={saving || uncertain}
                onChange={setEntryId}
              />
              {entries.error && <p role="alert">{entries.error}</p>}
              <div className={styles.field}>
                <label htmlFor="acquisition-accessioned-on">
                  Data de incorporação
                </label>
                <input
                  id="acquisition-accessioned-on"
                  name="accessioned_on"
                  type="date"
                  defaultValue={item?.accessioned_on ?? ""}
                />
                <p>
                  Opcional. Informe a data conhecida; deixe em branco quando
                  desconhecida.
                </p>
              </div>
              <div className={styles.field}>
                <label htmlFor="acquisition-item-notes">
                  Observações do vínculo
                </label>
                <textarea
                  id="acquisition-item-notes"
                  name="notes"
                  rows={3}
                  maxLength={10000}
                  defaultValue={item?.notes ?? ""}
                />
              </div>
            </>
          ) : (
            <div className={styles.field}>
              <p>
                O vínculo incorreto ficará no histórico. O item do acervo será
                preservado.
              </p>
              <label htmlFor="acquisition-item-reason">Justificativa *</label>
              <textarea
                id="acquisition-item-reason"
                name="reason"
                rows={3}
                required
                maxLength={2000}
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
            Voltar aos itens
          </button>
          <button
            type="submit"
            className={
              action === "void" ? styles.dangerButton : styles.primaryButton
            }
            disabled={saving || uncertain}
          >
            {saving ? "Salvando…" : acquisitionItemActionLabels[action]}
          </button>
        </div>
      </form>
      {createTitle !== null && (
        <CollectionItemCreateDialog
          contextLabel="aquisição"
          initialTitle={createTitle}
          onClose={() => setCreateTitle(null)}
          onSaved={(saved) => {
            setCreated((current) => [...current, saved]);
            setItemId(saved.id);
            setEntryId("");
            setCreateTitle(null);
            setNotice(
              "Item cadastrado e selecionado. Salve o vínculo para adicioná-lo à aquisição.",
            );
          }}
        />
      )}
    </>
  );
}
