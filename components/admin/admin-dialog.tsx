import { createPortal } from "react-dom";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import styles from "styles/admin.module.css";
import useDialogBackdrop from "hooks/use-dialog-backdrop";

export default function AdminDialog({
  titleId,
  descriptionId,
  initialFocus,
  busy,
  onClose,
  children,
  className,
}: {
  titleId: string;
  descriptionId?: string;
  initialFocus: RefObject<HTMLElement | null>;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [paused, setPaused] = useState(false);
  const [resumeContainer, setResumeContainer] = useState<Element | null>(null);
  const dirty = useRef(false);
  const resumeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (paused) resumeButton.current?.focus();
  }, [paused]);
  const previousOverflow = useRef("");
  const parentDialog = useRef<Element | null>(null);

  function close() {
    if (busy) return;
    // Keep the actual form mounted, including controlled inputs and files.
    if (dirty.current && ref.current?.querySelector("form")) {
      setResumeContainer(
        ref.current.parentElement?.closest("dialog[open]") ??
          parentDialog.current ??
          ref.current.closest(`.${styles.shell}`) ??
          document.body,
      );
      ref.current.close();
      document.body.style.overflow = previousOverflow.current;
      setPaused(true);
    } else onClose();
  }

  function resume() {
    setPaused(false);
    ref.current?.showModal();
    document.body.style.overflow = "hidden";
    initialFocus.current?.focus();
  }

  const backdrop = useDialogBackdrop(close, busy);
  useEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement;
    parentDialog.current = trigger?.closest("dialog[open]") ?? null;
    previousOverflow.current = document.body.style.overflow;
    dialog.showModal();
    initialFocus.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow.current;
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus();
    };
  }, [initialFocus]);
  return (
    <>
      {paused &&
        createPortal(
          <aside
            className={styles.pausedDialog}
            aria-label="Preenchimento em andamento"
          >
            <p>
              Seu preenchimento foi mantido nesta página. Retome antes de sair
              ou atualizar.
            </p>
            <button
              type="button"
              className={styles.primaryButton}
              onClick={resume}
              ref={resumeButton}
            >
              Retomar preenchimento
            </button>
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={onClose}
            >
              Descartar preenchimento
            </button>
          </aside>,
          resumeContainer ?? document.body,
        )}
      <dialog
        {...backdrop}
        ref={ref}
        onClickCapture={(event) => {
          const target = event.target as HTMLElement;
          if (
            target.closest("form") &&
            target.closest("[role='option'], button[aria-label^='Limpar']")
          )
            dirty.current = true;
        }}
        onChangeCapture={(event) => {
          if ((event.target as HTMLElement).closest("form"))
            dirty.current = true;
        }}
        className={`${styles.adminDialog} ${className ?? ""}`}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        aria-busy={busy}
        onCancel={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (!busy) close();
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key !== "Tab") return;
          const elements = Array.from(
            event.currentTarget.querySelectorAll<HTMLElement>(
              "button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], iframe, summary, [tabindex='0']",
            ),
          ).filter((element) => element.getClientRects().length > 0);
          const first = elements[0],
            last = elements[elements.length - 1];
          if (!first) event.preventDefault();
          else if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }}
      >
        {children}
      </dialog>
    </>
  );
}
