import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import AdminDialog from "./admin-dialog";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  entryResponseError,
  isEntryRecord,
  receiptLocalValue,
  type EntryRecordView,
} from "lib/admin/entry-records";
import styles from "styles/admin.module.css";

export default function EntryRecordActionDialog({
  item,
  action,
  onClose,
  onSaved,
}: {
  item: EntryRecordView;
  action: "receive" | "cancel" | "close";
  onClose: () => void;
  onSaved: (item: EntryRecordView) => void;
}) {
  const router = useRouter();
  const focusRef = useRef<HTMLButtonElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [receivedAt, setReceivedAt] = useState(receiptLocalValue);
  const [reason, setReason] = useState("");
  const closing = action === "close";
  const receiving = action === "receive";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    if (action === "cancel" && !reason.trim()) {
      setError("Informe a justificativa do cancelamento.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    lock.current = true;
    setSaving(true);
    setError("");
    let sent = false;
    try {
      await verifyAdminSession(
        AbortSignal.timeout(15000),
        `${action}:entry_records`,
      );
      sent = true;
      const response = await fetch(
        `/api/v1/entry_records/${encodeURIComponent(item.id)}/${action}`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            receiving
              ? { received_at: `${receivedAt}:00-03:00` }
              : closing
                ? {}
                : { reason: reason.trim() },
          ),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (!response.ok) throw await entryResponseError(response);
      const saved: unknown = await response.json();
      if (!isEntryRecord(saved)) throw new Error();
      onSaved(saved);
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar o resultado. Volte à listagem e atualize para conferir a situação antes de tentar novamente.",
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
    }
  }

  return (
    <AdminDialog
      titleId="entry-action-title"
      descriptionId="entry-action-description"
      initialFocus={focusRef}
      busy={saving}
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <div className={`${styles.formBody} ${styles.entryActionBody}`}>
          <h2 id="entry-action-title">
            {closing
              ? "Encerrar entrada"
              : receiving
                ? "Confirmar recebimento"
                : "Cancelar entrada"}{" "}
            · {item.entry_number}
          </h2>
          <p id="entry-action-description">
            {closing
              ? "Confirme o encerramento após resolver todos os itens válidos. O registro ficará disponível para consulta histórica e os vínculos não poderão ser alterados por este fluxo."
              : receiving
                ? "Confirme somente após a chegada do material ao museu. Seu usuário será registrado como responsável. Após confirmar, os dados do recebimento não poderão ser editados nem a entrada cancelada pelo fluxo comum. Esta ação não transfere a propriedade nem incorpora os itens ao acervo."
                : "O registro será mantido para consulta e auditoria. Esta ação não poderá ser desfeita. Se o material já foi recebido, volte e confirme o recebimento."}
          </p>
          {error && (
            <div
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className={styles.errorNotice}
            >
              {error}
            </div>
          )}
          {receiving ? (
            <div className={styles.field}>
              <label htmlFor="entry-received-at">
                Data e hora do recebimento *
              </label>
              <input
                id="entry-received-at"
                type="datetime-local"
                required
                value={receivedAt}
                max={receiptLocalValue()}
                onChange={(event) => setReceivedAt(event.target.value)}
                disabled={saving || uncertain}
                aria-describedby="entry-timezone"
              />
              <p id="entry-timezone">
                Horário de Fortaleza (UTC−3). Informe quando o material chegou
                ao museu.
              </p>
            </div>
          ) : !closing ? (
            <div className={styles.field}>
              <label htmlFor="entry-cancellation-reason">Justificativa *</label>
              <textarea
                id="entry-cancellation-reason"
                rows={4}
                required
                maxLength={2000}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                disabled={saving || uncertain}
                placeholder="Explique por que esta entrada precisa ser cancelada…"
              />
            </div>
          ) : null}
        </div>
        <div className={styles.featuresDialogFooter}>
          <button
            ref={focusRef}
            type="button"
            className={styles.secondaryButton}
            onClick={onClose}
            disabled={saving}
          >
            {uncertain ? "Voltar à listagem" : "Voltar"}
          </button>
          <button
            type="submit"
            className={
              action === "cancel" ? styles.dangerButton : styles.primaryButton
            }
            disabled={saving || uncertain}
          >
            {saving
              ? "Confirmando…"
              : closing
                ? "Encerrar entrada"
                : receiving
                  ? "Confirmar recebimento"
                  : "Cancelar entrada"}
          </button>
        </div>
      </form>
    </AdminDialog>
  );
}
