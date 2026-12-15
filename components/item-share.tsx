import { useId, useRef, useState } from "react";
import AdminDialog from "components/admin/admin-dialog";
import styles from "styles/admin.module.css";
import shareStyles from "styles/item-share.module.css";
import AdminIcon from "components/admin/icons";

export default function ItemShare({
  url,
  title,
  disabled = false,
}: {
  url: string;
  title: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  async function copyLink() {
    setBusy(true);
    try {
      await navigator.clipboard.writeText(url);
      setFeedback("Link copiado. Agora você pode colar em uma mensagem.");
    } catch {
      input.current?.focus();
      input.current?.select();
      setFeedback(
        "Não foi possível copiar automaticamente. Selecione e copie o link acima.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function shareLink() {
    setBusy(true);
    setFeedback("");
    try {
      await navigator.share({ title: `${title} | Museu Flora`, url });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError"))
        setFeedback(
          "Não foi possível compartilhar. Use Copiar link para enviar a mensagem.",
        );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={styles.secondaryButton}
        disabled={disabled}
        onClick={() => {
          setFeedback("");
          setOpen(true);
        }}
      >
        <AdminIcon name="share" />
        Compartilhar item
      </button>
      {open && (
        <AdminDialog
          titleId={`${id}-title`}
          descriptionId={`${id}-description`}
          initialFocus={input}
          busy={busy}
          onClose={() => setOpen(false)}
        >
          <div className={`${styles.deleteDialogBody} ${shareStyles.body}`}>
            <h2 id={`${id}-title`}>Compartilhar item</h2>
            <p>{title}</p>
            <p id={`${id}-description`}>
              Itens públicos podem ser consultados por visitantes. Itens
              privados exigem login e permissão de acesso ao acervo.
            </p>
            <div className={styles.field}>
              <label htmlFor={`${id}-url`}>Link do item</label>
              <input
                ref={input}
                id={`${id}-url`}
                type="url"
                value={url}
                readOnly
                onFocus={(event) => event.currentTarget.select()}
              />
            </div>
            <p role="status">{feedback}</p>
          </div>
          <div className={styles.deleteDialogFooter}>
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Fechar
            </button>
            {typeof navigator.share === "function" && (
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={busy}
                onClick={shareLink}
              >
                Compartilhar…
              </button>
            )}
            <button
              type="button"
              className={styles.primaryButton}
              disabled={busy}
              onClick={copyLink}
            >
              Copiar link
            </button>
          </div>
        </AdminDialog>
      )}
    </>
  );
}
