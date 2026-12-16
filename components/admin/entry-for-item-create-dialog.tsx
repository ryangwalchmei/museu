import { useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/router";
import { AdminRequestError, verifyEmbeddedAdminAction } from "lib/admin/client";
import {
  entryResponseError,
  type EntryRecordView,
} from "lib/admin/entry-records";
import { isEntryItem, type EntryItemView } from "lib/admin/entry-items";
import AdminDialog from "./admin-dialog";
import EntryRecordForm from "./entry-record-form";
import styles from "styles/admin.module.css";

export default function EntryForItemCreateDialog({
  itemId,
  initialTitle,
  features,
  onClose,
  onSaved,
}: {
  itemId: string;
  initialTitle: string;
  features: string[];
  onClose: () => void;
  onSaved: (link: EntryItemView, entry: EntryRecordView) => void;
}) {
  const router = useRouter();
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [entry, setEntry] = useState<EntryRecordView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const lock = useRef(false);
  async function link(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!entry || lock.current || uncertain) return;
    const data = new FormData(event.currentTarget);
    lock.current = true;
    setBusy(true);
    setError("");
    let sent = false;
    try {
      await verifyEmbeddedAdminAction(
        AbortSignal.timeout(15000),
        "create:entry_items",
      );
      sent = true;
      const response = await fetch("/api/v1/entry_items", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          entry_id: entry.id,
          item_id: itemId,
          condition_on_arrival:
            String(data.get("condition") ?? "").trim() || null,
          completeness_notes:
            String(data.get("completeness") ?? "").trim() || null,
        }),
      });
      if (!response.ok) throw await entryResponseError(response);
      const saved: unknown = await response.json();
      if (!isEntryItem(saved)) throw new Error();
      onSaved(saved, entry);
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        void router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar o vínculo. Consulte os itens da entrada antes de repetir a operação.",
        );
      } else
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível verificar seu acesso. Tente novamente.",
        );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return createPortal(
    <div onSubmit={(event) => event.stopPropagation()}>
      <AdminDialog
        titleId={id}
        initialFocus={heading}
        busy={busy}
        onClose={onClose}
      >
        <div className={styles.formBody}>
          <h2 id={id} ref={heading} tabIndex={-1}>
            Cadastrar entrada para este item
          </h2>
          <p>
            Primeiro salve o rascunho da entrada; depois, vincule o item. Os
            dados da aquisição serão mantidos.
          </p>
          <p>
            Confirme o recebimento na entrada antes de aprovar a aquisição. Os
            registros criados continuarão salvos mesmo se você cancelar a
            aquisição.
          </p>
        </div>
        {!entry ? (
          <EntryRecordForm
            features={features}
            initialName={initialTitle}
            onSaved={setEntry}
            onCancel={onClose}
            onBusyChange={setBusy}
          />
        ) : (
          <form onSubmit={link}>
            <div className={styles.formBody}>
              <p role="status">
                Rascunho {entry.entry_number} — {entry.title} salvo. Agora
                vincule o item à entrada.
              </p>
              {error && (
                <p className={styles.errorNotice} role="alert">
                  {error}
                </p>
              )}
              <a
                href={`/admin/entradas?consulta=${encodeURIComponent(entry.id)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Consultar entrada em outra aba
              </a>
              <div className={styles.field}>
                <label htmlFor={`${id}-condition`}>Condição na chegada</label>
                <textarea
                  id={`${id}-condition`}
                  name="condition"
                  rows={3}
                  maxLength={10000}
                  disabled={busy || uncertain}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor={`${id}-completeness`}>Completude do item</label>
                <textarea
                  id={`${id}-completeness`}
                  name="completeness"
                  rows={3}
                  maxLength={10000}
                  disabled={busy || uncertain}
                />
              </div>
            </div>
            <div className={styles.formFooter}>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={busy}
                onClick={onClose}
              >
                Fechar
              </button>
              <button
                type="submit"
                className={styles.primaryButton}
                disabled={busy || uncertain}
              >
                {busy ? "Vinculando…" : "Vincular item e selecionar entrada"}
              </button>
            </div>
          </form>
        )}
      </AdminDialog>
    </div>,
    document.body,
  );
}
