import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import { isUnbannedUserRecord } from "lib/admin/users";
import type { AdminUserRecord } from "lib/admin/types";
import AdminDialog from "./admin-dialog";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export default function UserUnbanDialog({
  user,
  onClose,
  onUnbanned,
  onRefresh,
}: {
  user: AdminUserRecord;
  onClose: () => void;
  onUnbanned: () => void;
  onRefresh: () => void;
}) {
  const router = useRouter();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const lock = useRef(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [invalidReason, setInvalidReason] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || needsRefresh) return;
    if (!reason.trim()) {
      setInvalidReason(true);
      setError("Informe o motivo para desfazer o banimento.");
      reasonRef.current?.focus();
      return;
    }
    lock.current = true;
    setPending(true);
    setError("");
    let sent = false;
    try {
      await verifyAdminSession(AbortSignal.timeout(15000), "unban:user");
      sent = true;
      const response = await fetch(
        `/api/v1/users/${encodeURIComponent(user.username)}/unban`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: reason.trim() }),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (response.status === 401)
        throw new AdminRequestError("Sua sessão expirou.", 401);
      if (response.status === 403)
        throw new AdminRequestError(
          "Você não tem permissão para desfazer o banimento deste usuário.",
          403,
        );
      if (response.status === 404 || response.status === 409) {
        setNeedsRefresh(true);
        throw new AdminRequestError(
          response.status === 409
            ? "Este usuário não está mais banido. Atualize a listagem para consultar a situação atual."
            : "Este usuário não está mais disponível. Atualize a listagem.",
          response.status,
        );
      }
      if (!response.ok) {
        if (response.status >= 500) throw new Error();
        const body = await response.json().catch(() => null);
        throw new AdminRequestError(
          body?.message ||
            "Não foi possível desfazer o banimento. Tente novamente.",
          response.status,
        );
      }
      const saved: unknown = await response.json();
      if (!isUnbannedUserRecord(saved) || saved.id !== user.id) {
        throw new Error();
      }

      onUnbanned();
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setNeedsRefresh(true);
        setError(
          "Não foi possível confirmar se o banimento foi desfeito. Atualize a listagem e confira a situação do usuário antes de tentar novamente.",
        );
      } else {
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível verificar seu acesso. Confira sua conexão e tente novamente.",
        );
      }
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  return (
    <AdminDialog
      titleId="unban-user-title"
      descriptionId="unban-user-name unban-user-effects"
      initialFocus={cancelRef}
      busy={pending}
      onClose={needsRefresh ? onRefresh : onClose}
    >
      <form onSubmit={submit} noValidate>
        <div className={styles.deleteDialogBody}>
          <span className={styles.deleteIcon}>
            <AdminIcon name="check" />
          </span>
          <h2 id="unban-user-title">Desfazer banimento?</h2>
          <p id="unban-user-name" className={styles.deleteCollectionName}>
            {user.username}
            <br />
            <small>{user.email}</small>
          </p>
          <div id="unban-user-effects" className={styles.deleteEffects}>
            <p>Ao confirmar:</p>
            <ul>
              <li>
                O banimento será removido. O usuário precisará fazer um novo
                login.
              </li>
              <li>
                As permissões anteriores serão preservadas. Outras restrições da
                conta, como ativação pendente, continuarão válidas.
              </li>
              <li>
                A justificativa e o responsável ficarão registrados na
                auditoria.
              </li>
            </ul>
          </div>
          <div className={`${styles.field} ${styles.userBanReason}`}>
            <label htmlFor="unban-user-reason">
              Justificativa para desfazer o banimento *
            </label>
            <textarea
              ref={reasonRef}
              id="unban-user-reason"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setInvalidReason(false);
                setError("");
              }}
              disabled={pending || needsRefresh}
              rows={3}
              required
              aria-invalid={invalidReason}
              aria-describedby={error ? "unban-user-error" : undefined}
            />
          </div>
          {error && (
            <p
              id="unban-user-error"
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className={styles.errorNotice}
            >
              {error}
            </p>
          )}
        </div>
        <div className={styles.deleteDialogFooter}>
          <button
            ref={cancelRef}
            type="button"
            className={styles.secondaryButton}
            disabled={pending}
            onClick={needsRefresh ? onRefresh : onClose}
          >
            Cancelar
          </button>
          {needsRefresh ? (
            <button
              type="button"
              className={styles.primaryButton}
              onClick={onRefresh}
            >
              <AdminIcon name="refresh" />
              Atualizar listagem
            </button>
          ) : (
            <button
              type="submit"
              className={styles.primaryButton}
              disabled={pending}
            >
              {pending ? (
                <span className={styles.spinner} />
              ) : (
                <AdminIcon name="check" />
              )}
              {pending ? "Desfazendo…" : "Desfazer banimento"}
            </button>
          )}
        </div>
      </form>
    </AdminDialog>
  );
}
