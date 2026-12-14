import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import AdminDialog from "components/admin/admin-dialog";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  isInvitationRecord,
  type InvitationRecord,
} from "lib/admin/invitations";
import styles from "styles/admin.module.css";

export default function InvitationActionDialog({
  invitation,
  action,
  onClose,
  onComplete,
}: {
  invitation: InvitationRecord;
  action: "resend" | "revoke";
  onClose: () => void;
  onComplete: (message: string) => void;
}) {
  const router = useRouter();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const lock = useRef(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(false);
  const [error, setError] = useState("");
  const revoke = action === "revoke";
  const title = revoke ? "Revogar convite" : "Reenviar convite";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (lock.current || refresh || (revoke && !reason.trim())) return;
    lock.current = true;
    setSaving(true);
    setError("");
    let sent = false;
    try {
      const signal = AbortSignal.timeout(20000);
      await verifyAdminSession(signal, "create:user");
      sent = true;
      const response = await fetch(
        `/api/v1/user-invitations/${invitation.id}/${action}`,
        {
          method: "POST",
          credentials: "same-origin",
          signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(revoke ? { reason: reason.trim() } : {}),
        },
      );
      if (response.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (response.status >= 500) throw new Error("Resultado não confirmado.");
      const data = await response.json();
      if (!response.ok) {
        if ([403, 404, 409].includes(response.status)) setRefresh(true);
        throw new AdminRequestError(
          `${data.message || "Não foi possível concluir a operação."} ${data.action || ""}`,
          response.status,
        );
      }
      if (!isInvitationRecord(data)) throw new Error("Resposta inválida.");
      onComplete(
        revoke
          ? "Convite revogado."
          : "Convite reenviado. O link anterior não pode mais ser utilizado.",
      );
    } catch (failure) {
      const uncertain = sent && !(failure instanceof AdminRequestError);
      if (uncertain) setRefresh(true);
      setError(
        uncertain
          ? "Não foi possível confirmar a operação. Atualize a lista antes de tentar novamente."
          : failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível conectar. Tente novamente.",
      );
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  return (
    <AdminDialog
      titleId="invitation-action-title"
      descriptionId="invitation-action-description"
      initialFocus={cancelRef}
      busy={saving}
      onClose={refresh ? () => onComplete("") : onClose}
    >
      <form onSubmit={submit}>
        <div className={styles.deleteDialogBody}>
          <h2 id="invitation-action-title">{title}</h2>
          <p className={styles.invitationEmail}>{invitation.email}</p>
          <p id="invitation-action-description">
            {revoke
              ? "O link deixará de funcionar e a pessoa não poderá concluir o cadastro com este convite."
              : "Um novo link válido por 48 horas será enviado. O link anterior deixará de funcionar. Aguarde ao menos um minuto entre envios."}
          </p>
          {revoke && (
            <div className={styles.field}>
              <label htmlFor="invitation-reason">Justificativa *</label>
              <textarea
                id="invitation-reason"
                required
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                disabled={saving || refresh}
              />
              <p>O motivo e o responsável ficam registrados na auditoria.</p>
            </div>
          )}
          {error && (
            <p
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className={styles.errorNotice}
            >
              {error}
            </p>
          )}
        </div>
        <div className={styles.formFooter}>
          <button
            ref={cancelRef}
            type="button"
            className={styles.secondaryButton}
            disabled={saving}
            onClick={refresh ? () => onComplete("") : onClose}
          >
            Cancelar
          </button>
          {refresh ? (
            <button
              type="button"
              className={styles.primaryButton}
              onClick={() => onComplete("")}
            >
              Atualizar lista
            </button>
          ) : (
            <button
              type="submit"
              className={styles.primaryButton}
              disabled={saving || (revoke && !reason.trim())}
            >
              {saving ? "Aguarde…" : title}
            </button>
          )}
        </div>
      </form>
    </AdminDialog>
  );
}
