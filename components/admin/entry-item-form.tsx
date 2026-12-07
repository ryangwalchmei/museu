import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  entryResponseError,
  receiptLocalValue,
  type EntryRecordView,
} from "lib/admin/entry-records";
import {
  entryItemActionLabels,
  isEntryItem,
  type EntryItemAction,
  type EntryItemOption,
  type EntryItemView,
} from "lib/admin/entry-items";
import useEntryOptions from "hooks/use-entry-options";
import CollectionItemCreateDialog from "./collection-item-create-dialog";
import EntryItemPicker from "./entry-item-picker";
import styles from "styles/admin.module.css";

export default function EntryItemForm({
  entry,
  action,
  item,
  options,
  features,
  onCancel,
  onSaved,
  onBusyChange,
}: {
  entry: EntryRecordView;
  action: EntryItemAction;
  item?: EntryItemView;
  options: EntryItemOption[];
  features: string[];
  onCancel: () => void;
  onSaved: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const router = useRouter();
  const [itemId, setItemId] = useState(item?.item_id ?? "");
  const [createTitle, setCreateTitle] = useState<string | null>(null);
  const [createdItems, setCreatedItems] = useState<EntryItemOption[]>([]);
  const [createdNotice, setCreatedNotice] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const documents = useEntryOptions(
    false,
    action === "resolve" && features.includes("read:documents"),
  );
  const choosing = action === "create" || action === "supersede";
  const reasonRequired = action === "void" || action === "supersede";
  useEffect(() => {
    heading.current?.focus();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    const form = new FormData(event.currentTarget);
    if (choosing && !itemId) {
      setError("Selecione um item nas sugestões antes de continuar.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    const input: Record<string, unknown> = {};
    if (choosing) {
      input.entry_id = entry.id;
      input.item_id = itemId;
    }
    if (["create", "update", "supersede"].includes(action)) {
      for (const field of [
        "condition_on_arrival",
        "completeness_notes",
        "notes",
      ])
        input[field] = String(form.get(field) ?? "").trim() || null;
    }
    if (reasonRequired) input.reason = String(form.get("reason") ?? "").trim();
    if (action === "resolve") {
      input.outcome = form.get("outcome");
      input.resolved_at = `${form.get("resolved_at")}:00-03:00`;
      input.resolution_document_id = documentId || null;
    }
    lock.current = true;
    setSaving(true);
    onBusyChange(true);
    setError("");
    let sent = false;
    try {
      await verifyAdminSession(
        AbortSignal.timeout(15000),
        `${action}:entry_items`,
      );
      sent = true;
      const path =
        action === "create"
          ? "/api/v1/entry_items"
          : `/api/v1/entry_items/${encodeURIComponent(item!.id)}${action === "update" ? "" : `/${action}`}`;
      const response = await fetch(path, {
        method: action === "update" ? "PATCH" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw await entryResponseError(response);
      if (!isEntryItem(await response.json())) throw new Error();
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
          {entryItemActionLabels[action]}
        </h4>
        {action === "void" && (
          <p>
            Use apenas para um vínculo incorreto. O registro será preservado no
            histórico. Para registrar uma devolução, use “Registrar resolução”.
          </p>
        )}
        {action === "supersede" && (
          <p>
            O vínculo original ficará no histórico com a justificativa. O
            substituto ficará pendente e precisará de uma nova resolução.
          </p>
        )}
        {action === "resolve" && (
          <p>
            Registre o que aconteceu com o item após o recebimento. A
            incorporação será registrada pelo procedimento de aquisição.
          </p>
        )}
        {createdNotice && <p role="status">{createdNotice}</p>}
        {error && (
          <p
            ref={errorRef}
            tabIndex={-1}
            className={styles.fieldError}
            role="alert"
          >
            {error}
          </p>
        )}
        <fieldset
          disabled={saving || uncertain}
          className={styles.entryItemFields}
        >
          {choosing && (
            <EntryItemPicker
              name="linked-item"
              label="Item do acervo *"
              hint="Pesquise pelo título ou código e selecione uma sugestão. Itens já vinculados não aparecem novamente."
              options={[...options, ...createdItems].map((option) => ({
                id: option.id,
                label: `${option.title} · ${option.record_code}`,
              }))}
              value={itemId}
              onChange={setItemId}
              onCreate={
                features.includes("create:collection_items")
                  ? setCreateTitle
                  : undefined
              }
              disabled={saving || uncertain}
            />
          )}
          {["create", "update", "supersede"].includes(action) && (
            <>
              <div className={styles.field}>
                <label htmlFor="arrival-condition">Estado na chegada</label>
                <textarea
                  id="arrival-condition"
                  name="condition_on_arrival"
                  rows={3}
                  maxLength={10000}
                  defaultValue={item?.condition_on_arrival ?? ""}
                  placeholder="Descreva o estado observado, sem presumir informações desconhecidas."
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="arrival-completeness">
                  Partes e acessórios
                </label>
                <textarea
                  id="arrival-completeness"
                  name="completeness_notes"
                  rows={2}
                  maxLength={10000}
                  defaultValue={item?.completeness_notes ?? ""}
                  placeholder="Partes presentes, acessórios ou ausências observadas."
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="entry-item-notes">Observações</label>
                <textarea
                  id="entry-item-notes"
                  name="notes"
                  rows={2}
                  maxLength={10000}
                  defaultValue={item?.notes ?? ""}
                />
              </div>
            </>
          )}
          {action === "resolve" && (
            <>
              <div className={styles.field}>
                <label htmlFor="item-outcome">Desfecho *</label>
                <select
                  id="item-outcome"
                  name="outcome"
                  required
                  defaultValue=""
                >
                  <option value="" disabled>
                    Selecione o desfecho
                  </option>
                  <option value="returned">Devolvido</option>
                  <option value="other">Outro desfecho</option>
                </select>
              </div>
              <div className={styles.field}>
                <label htmlFor="item-resolved-at">
                  Data e hora da resolução *
                </label>
                <input
                  id="item-resolved-at"
                  name="resolved_at"
                  type="datetime-local"
                  required
                  defaultValue={receiptLocalValue()}
                  max={receiptLocalValue()}
                />
                <p>
                  Horário de Fortaleza (UTC−3). A resolução não pode anteceder o
                  recebimento.
                </p>
              </div>
              {features.includes("read:documents") ? (
                documents.documentsReady ? (
                  <EntryItemPicker
                    name="resolution-document"
                    label="Documento de resolução"
                    hint="Opcional. Selecione um documento comprobatório já cadastrado."
                    options={documents.documents}
                    value={documentId}
                    onChange={setDocumentId}
                    disabled={saving || uncertain}
                  />
                ) : (
                  <p role="status">
                    {documents.error || "Carregando documentos…"} O vínculo do
                    documento é opcional.
                  </p>
                )
              ) : (
                <p>
                  Você não tem permissão para consultar documentos. A resolução
                  pode ser registrada sem documento vinculado.
                </p>
              )}
            </>
          )}
          {reasonRequired && (
            <div className={styles.field}>
              <label htmlFor="entry-item-reason">Justificativa *</label>
              <textarea
                id="entry-item-reason"
                name="reason"
                required
                maxLength={2000}
                rows={3}
                placeholder="Explique o erro e por que o vínculo precisa ser corrigido."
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
            {saving ? "Salvando…" : entryItemActionLabels[action]}
          </button>
        </div>
      </form>
      {createTitle !== null && (
        <CollectionItemCreateDialog
          initialTitle={createTitle}
          onClose={() => setCreateTitle(null)}
          onSaved={(created) => {
            setCreatedItems((current) => [...current, created]);
            setItemId(created.id);
            setCreateTitle(null);
            setCreatedNotice(
              "Item cadastrado e selecionado. Salve o vínculo para adicioná-lo à entrada.",
            );
          }}
        />
      )}
    </>
  );
}
