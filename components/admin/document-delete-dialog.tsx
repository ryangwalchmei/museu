import { useRef, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import type { DocumentRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import AdminDialog from "./admin-dialog";
import styles from "styles/admin.module.css";

export default function DocumentDeleteDialog({
  item,
  onCancel,
  onDeleted,
  onRefresh,
}: {
  item: DocumentRecord;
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
      await verifyAdminSession(AbortSignal.timeout(15000), "delete:documents");
      sent = true;
      const response = await fetch(
        `/api/v1/documents/${encodeURIComponent(item.id)}`,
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
          "Você não tem permissão para excluir documentos.",
          403,
        );
      if (response.status === 404) {
        setNeedsRefresh(true);
        throw new AdminRequestError(
          "Este documento não está mais disponível. Atualize a listagem para consultar os documentos existentes.",
          404,
        );
      }
      if (!response.ok) {
        if (response.status >= 500) throw new Error();
        const body = await response.json().catch(() => null);
        throw new AdminRequestError(
          body?.message ||
            "Não foi possível excluir o documento. Tente novamente.",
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
          "Não foi possível confirmar a exclusão. Atualize a listagem para verificar se o documento foi removido antes de tentar novamente.",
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
      titleId="delete-document-title"
      descriptionId="delete-document-name delete-document-effects delete-document-restore"
      initialFocus={cancelRef}
      busy={deleting}
      onClose={onCancel}
    >
      <div className={styles.deleteDialogBody}>
        <span className={styles.deleteIcon}>
          <AdminIcon name="trash" />
        </span>
        <h2 id="delete-document-title">Excluir documento?</h2>
        <p id="delete-document-name" className={styles.deleteCollectionName}>
          {item.title}
        </p>
        <div id="delete-document-effects" className={styles.deleteEffects}>
          <p>Ao confirmar a exclusão:</p>
          <ul>
            <li>O documento deixará de aparecer na listagem e nas buscas.</li>
            <li>O registro e o arquivo serão preservados no histórico.</li>
            <li>
              Novos links de download não serão emitidos. Links já emitidos
              podem funcionar até expirar.
            </li>
            <li>A data e o responsável pela exclusão serão registrados.</li>
          </ul>
        </div>
        <p id="delete-document-restore" className={styles.deleteRestore}>
          Não há opção de restaurar documentos pelo painel atualmente.
        </p>
        <div className={styles.field}>
          <label htmlFor="document-delete-reason">
            Justificativa da exclusão *
          </label>
          <textarea
            id="document-delete-reason"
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
            {deleting ? "Excluindo…" : "Excluir documento"}
          </button>
        )}
      </div>
    </AdminDialog>
  );
}
