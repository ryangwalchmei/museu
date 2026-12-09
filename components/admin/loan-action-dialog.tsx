import { loanActionLabels, type LoanAction } from "lib/admin/loan-items";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import AdminDialog from "./admin-dialog";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import { entryResponseError, isLoan, type LoanView } from "lib/admin/loans";
import styles from "styles/admin.module.css";

export default function LoanActionDialog({
  item,
  action,
  onClose,
  onSaved,
}: {
  item: LoanView;
  action: LoanAction;
  onClose: () => void;
  onSaved: (item: LoanView) => void;
}) {
  const router = useRouter();
  const focusRef = useRef<HTMLButtonElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [reason, setReason] = useState("");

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
      await verifyAdminSession(AbortSignal.timeout(15000), `${action}:loans`);
      sent = true;
      const response = await fetch(
        `/api/v1/loans/${encodeURIComponent(item.id)}/${action}`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            action === "cancel" ? { reason: reason.trim() } : {},
          ),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (!response.ok) throw await entryResponseError(response);
      const saved: unknown = await response.json();
      if (!isLoan(saved)) throw new Error();
      onSaved(saved);
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar o resultado. Volte à consulta e atualize para conferir a situação antes de tentar novamente.",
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
            {loanActionLabels[action]} · {item.loan_number}
          </h2>
          <p id="entry-action-description">
            {action === "approve"
              ? "Confira os itens e as datas. Termo e seguro são opcionais. A aprovação fixa os dados e as condições dos vínculos; eles não poderão ser editados nesta tela. Depois, ative o empréstimo para registrar sua execução."
              : action === "activate"
                ? "O empréstimo ficará em andamento. Registre a expedição, o recebimento e a devolução de cada item conforme acontecerem. Nenhuma movimentação será registrada automaticamente."
                : action === "close"
                  ? "Confirme que todos os itens foram devolvidos ou cancelados. O empréstimo será encerrado e permanecerá disponível para consulta e auditoria."
                  : "O empréstimo e seus itens ainda planejados serão cancelados. O histórico será preservado. Esta operação só é permitida antes da primeira expedição e não poderá ser desfeita."}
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
          {action === "cancel" && (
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
                placeholder="Explique por que este empréstimo precisa ser cancelado…"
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
            {uncertain ? "Voltar à consulta" : "Voltar"}
          </button>
          <button
            type="submit"
            className={
              action === "cancel" ? styles.dangerButton : styles.primaryButton
            }
            disabled={saving || uncertain}
          >
            {saving ? "Salvando…" : loanActionLabels[action]}
          </button>
        </div>
      </form>
    </AdminDialog>
  );
}
