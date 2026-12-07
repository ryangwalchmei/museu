import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import AdminDialog from "./admin-dialog";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  entryResponseError,
  isAcquisition,
  type AcquisitionView,
} from "lib/admin/acquisitions";
import styles from "styles/admin.module.css";

export default function AcquisitionApproveDialog({
  item,
  onClose,
  onSaved,
}: {
  item: AcquisitionView;
  onClose: () => void;
  onSaved: (item: AcquisitionView) => void;
}) {
  const router = useRouter();
  const focusRef = useRef<HTMLButtonElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    lock.current = true;
    setSaving(true);
    setError("");
    let sent = false;
    try {
      await verifyAdminSession(
        AbortSignal.timeout(15000),
        "approve:acquisitions",
      );
      sent = true;
      const response = await fetch(
        `/api/v1/acquisitions/${encodeURIComponent(item.id)}/approve`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (!response.ok) throw await entryResponseError(response);
      const saved: unknown = await response.json();
      if (!isAcquisition(saved)) throw new Error();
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
            Aprovar aquisição · {item.acquisition_number}
          </h2>
          <p id="entry-action-description">
            Todos os itens válidos desta aquisição serão incorporados ao acervo.
            Os vínculos de entrada associados serão marcados como incorporados.
            Após a aprovação, a aquisição e seus vínculos não poderão ser
            editados nesta tela. Confira os itens e o documento de transferência
            antes de continuar.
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
            className={styles.primaryButton}
            disabled={saving || uncertain}
          >
            {saving ? "Aprovando…" : "Aprovar aquisição"}
          </button>
        </div>
      </form>
    </AdminDialog>
  );
}
