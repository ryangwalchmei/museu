import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import AdminDialog from "./admin-dialog";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  entryResponseError,
  isExhibition,
  formatEntryDate,
  type ExhibitionView,
} from "lib/admin/exhibitions";
import styles from "styles/admin.module.css";

export default function ExhibitionActionDialog({
  item,
  mode,
  onClose,
  onSaved,
}: {
  item: ExhibitionView;
  mode: "schedule" | "cancel" | "delete";
  onClose: () => void;
  onSaved: (item: ExhibitionView | null) => void;
}) {
  const router = useRouter();
  const focusRef = useRef<HTMLButtonElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const label = {
    schedule: "Agendar exposição",
    cancel: "Cancelar exposição",
    delete: "Excluir rascunho",
  }[mode];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    if (mode !== "schedule" && !reason.trim()) {
      setError("Informe a justificativa.");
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
        `${mode}:exhibitions`,
      );
      sent = true;
      const response = await fetch(
        `/api/v1/exhibitions/${encodeURIComponent(item.id)}${mode === "delete" ? "" : `/${mode}`}`,
        {
          method: mode === "delete" ? "DELETE" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            mode === "schedule" ? {} : { reason: reason.trim() },
          ),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (!response.ok) throw await entryResponseError(response);
      if (mode === "delete") {
        if (response.status !== 204) throw new Error();
        onSaved(null);
      } else {
        const saved: unknown = await response.json();
        if (!isExhibition(saved)) throw new Error();
        onSaved(saved);
      }
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        void router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar o resultado. Volte à listagem e atualize antes de tentar novamente.",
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
      titleId="exhibition-action-title"
      descriptionId="exhibition-action-description"
      initialFocus={focusRef}
      busy={saving}
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <div className={`${styles.formBody} ${styles.entryActionBody}`}>
          <h2 id="exhibition-action-title">
            {label} · {item.title}
          </h2>
          <p id="exhibition-action-description">
            {mode === "schedule"
              ? `O início previsto é ${formatEntryDate(item.starts_on, true)}. Agendar confirma o planejamento; a exposição não será iniciada automaticamente.`
              : mode === "cancel"
                ? "A exposição será cancelada e mantida para consulta e auditoria. Esta ação não poderá ser desfeita."
                : "O rascunho será removido da listagem. O histórico e a justificativa serão preservados na auditoria."}
          </p>
          {mode === "schedule" && item.is_public && (
            <p>
              Após o agendamento, esta exposição ficará disponível para consulta
              pública.
            </p>
          )}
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
          {mode !== "schedule" && (
            <div className={styles.field}>
              <label htmlFor="exhibition-action-reason">Justificativa *</label>
              <textarea
                id="exhibition-action-reason"
                required
                maxLength={2000}
                rows={4}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                disabled={saving || uncertain}
              />
            </div>
          )}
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
              mode === "schedule" ? styles.primaryButton : styles.dangerButton
            }
            disabled={saving || uncertain}
          >
            {saving ? "Salvando…" : label}
          </button>
        </div>
      </form>
    </AdminDialog>
  );
}
