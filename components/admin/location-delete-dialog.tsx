import { useRef, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import type { LocationRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import AdminDialog from "./admin-dialog";
import styles from "styles/admin.module.css";

export default function LocationDeleteDialog({
  location,
  onCancel,
  onDeleted,
  onRefresh,
}: {
  location: LocationRecord;
  onCancel: () => void;
  onDeleted: () => void;
  onRefresh: () => void;
}) {
  const router = useRouter();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const lock = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [needsRefresh, setNeedsRefresh] = useState(false);

  async function remove() {
    if (lock.current || needsRefresh) return;
    if (!reason.trim()) {
      setError("Informe a justificativa da exclusão.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    lock.current = true;
    setDeleting(true);
    setError("");
    let sent = false;
    try {
      await verifyAdminSession(AbortSignal.timeout(15000), "delete:locations");
      sent = true;
      const response = await fetch(
        `/api/v1/locations/${encodeURIComponent(location.id)}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: reason.trim() }),
          credentials: "same-origin",
          signal: AbortSignal.timeout(20000),
        },
      );
      if (response.status === 401)
        throw new AdminRequestError("Sua sessão expirou.", 401);
      if (response.status === 403)
        throw new AdminRequestError(
          "Você não tem permissão para excluir localizações.",
          403,
        );
      if (response.status === 404) {
        setNeedsRefresh(true);
        throw new AdminRequestError(
          "Esta localização não está mais disponível. Atualize a listagem para consultar as localizações existentes.",
          404,
        );
      }
      if (!response.ok) {
        if (response.status >= 500) throw new Error();
        const body = await response.json().catch(() => null);
        throw new AdminRequestError(
          response.status === 409
            ? "Esta localização possui sublocais ativos. Desative ou transfira esses sublocais antes de continuar."
            : body?.message ||
                "Não foi possível excluir a localização. Tente novamente.",
          response.status,
        );
      }
      onDeleted();
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setNeedsRefresh(true);
        setError(
          "Não foi possível confirmar a exclusão. Atualize a listagem para verificar se a localização foi removida antes de tentar novamente.",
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
      setDeleting(false);
    }
  }

  return (
    <AdminDialog
      titleId="delete-location-title"
      descriptionId="delete-location-name delete-location-effects delete-location-restore"
      initialFocus={cancelRef}
      busy={deleting}
      onClose={onCancel}
    >
      <div className={styles.deleteDialogBody}>
        <span className={styles.deleteIcon}>
          <AdminIcon name="trash" />
        </span>
        <h2 id="delete-location-title">Excluir localização?</h2>
        <p id="delete-location-name" className={styles.deleteCollectionName}>
          {location.name}
        </p>
        <div id="delete-location-effects" className={styles.deleteEffects}>
          <p>Ao confirmar a exclusão:</p>
          <ul>
            <li>
              Se houver sublocais ativos em qualquer nível, a exclusão será
              bloqueada. Desative ou transfira esses sublocais primeiro.
            </li>
            <li>
              A localização será desativada e deixará de aparecer na listagem e
              nas buscas.
            </li>
            <li>
              Não será mais possível consultar ou editar esta localização pelo
              painel.
            </li>
            <li>
              O registro será preservado no histórico, com a data da exclusão e
              a identificação de quem a realizou.
            </li>
            <li>
              Os sublocais inativos não são excluídos em conjunto. Eles
              permanecem registrados, mas o local superior deixará de estar
              disponível.
            </li>
          </ul>
        </div>
        <p id="delete-location-restore" className={styles.deleteRestore}>
          Não há opção de restaurar localizações pelo painel atualmente.
        </p>
        <div className={styles.field}>
          <label htmlFor="location-delete-reason">
            Justificativa da exclusão *
          </label>
          <textarea
            id="location-delete-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            disabled={deleting}
            rows={3}
            required
          />
        </div>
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
      <div className={styles.deleteDialogFooter}>
        <button
          ref={cancelRef}
          type="button"
          className={styles.secondaryButton}
          disabled={deleting}
          onClick={onCancel}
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
            type="button"
            className={styles.dangerButton}
            disabled={deleting}
            onClick={remove}
          >
            {deleting ? (
              <span className={styles.spinner} />
            ) : (
              <AdminIcon name="trash" />
            )}
            {deleting ? "Excluindo…" : "Excluir localização"}
          </button>
        )}
      </div>
    </AdminDialog>
  );
}
