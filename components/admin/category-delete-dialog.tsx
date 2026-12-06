import { useRef, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import type { CategoryRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import AdminDialog from "./admin-dialog";
import styles from "styles/admin.module.css";

export default function CategoryDeleteDialog({
  category,
  onCancel,
  onDeleted,
  onRefresh,
}: {
  category: CategoryRecord;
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
      await verifyAdminSession(AbortSignal.timeout(15000), "remove:categories");
      sent = true;
      const response = await fetch(
        `/api/v1/categories/${encodeURIComponent(category.id)}`,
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
          "Você não tem permissão para excluir categorias.",
          403,
        );
      if (response.status === 404) {
        setNeedsRefresh(true);
        throw new AdminRequestError(
          "Esta categoria não está mais disponível. Atualize a listagem para consultar as categorias existentes.",
          404,
        );
      }
      if (!response.ok) {
        if (response.status >= 500) throw new Error();
        const body = await response.json().catch(() => null);
        throw new AdminRequestError(
          response.status === 409
            ? "Esta categoria possui subcategorias vinculadas. Transfira ou exclua as subcategorias antes de continuar."
            : body?.message ||
                "Não foi possível excluir a categoria. Tente novamente.",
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
          "Não foi possível confirmar a exclusão. Atualize a listagem para verificar se a categoria foi removida antes de tentar novamente.",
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
      titleId="delete-category-title"
      descriptionId="delete-category-name delete-category-effects delete-category-restore"
      initialFocus={cancelRef}
      busy={deleting}
      onClose={onCancel}
    >
      <div className={styles.deleteDialogBody}>
        <span className={styles.deleteIcon}>
          <AdminIcon name="trash" />
        </span>
        <h2 id="delete-category-title">Excluir categoria?</h2>
        <p id="delete-category-name" className={styles.deleteCollectionName}>
          {category.name}
        </p>
        <div id="delete-category-effects" className={styles.deleteEffects}>
          <p>Ao confirmar a exclusão:</p>
          <ul>
            <li>
              Se houver subcategorias vinculadas, a exclusão será bloqueada.
              Transfira ou exclua essas subcategorias primeiro.
            </li>
            <li>
              A categoria será desativada e deixará de aparecer na listagem e
              nas buscas.
            </li>
            <li>
              Não será mais possível consultar ou editar esta categoria pelo
              painel.
            </li>
            <li>
              O registro será preservado no histórico, com a data da exclusão e
              a identificação de quem a realizou.
            </li>
          </ul>
        </div>
        <p id="delete-category-restore" className={styles.deleteRestore}>
          Não há opção de restaurar categorias pelo painel atualmente.
        </p>
        <div className={styles.field}>
          <label htmlFor="category-delete-reason">
            Justificativa da exclusão *
          </label>
          <textarea
            id="category-delete-reason"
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
            {deleting ? "Excluindo…" : "Excluir categoria"}
          </button>
        )}
      </div>
    </AdminDialog>
  );
}
