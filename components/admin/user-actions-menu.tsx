import { useId, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import type { AdminUserRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export default function UserActionsMenu({
  user,
  onEditFeatures,
  onBan,
  onUnban,
  canReadAudit,
}: {
  user: AdminUserRecord;
  onEditFeatures?: () => void;
  onBan?: () => void;
  onUnban?: () => void;
  canReadAudit: boolean;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  function close() {
    menu.current?.hidePopover();
    trigger.current?.focus();
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    );
    const index = items.indexOf(document.activeElement as HTMLElement);
    const positions: Record<string, number> = {
      ArrowDown: (index + 1) % items.length,
      ArrowUp: (index - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    if (event.key in positions) {
      event.preventDefault();
      items[positions[event.key]]?.focus();
    }
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") event.preventDefault();
      close();
    }
  }

  if (!onEditFeatures && !onBan && !onUnban && !canReadAudit) return null;

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={styles.iconButton}
        aria-label={`Ações de ${user.username}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        popoverTarget={id}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            menu.current?.showPopover();
          }
        }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
          <circle cx="12" cy="5" r="1.5" />
          <circle cx="12" cy="12" r="1.5" />
          <circle cx="12" cy="19" r="1.5" />
        </svg>
      </button>
      <div
        id={id}
        ref={menu}
        popover="auto"
        role="menu"
        aria-label={`Ações de ${user.username}`}
        className={styles.userActionsMenu}
        onKeyDown={navigate}
        onToggle={(event) => {
          const opened = event.newState === "open";
          setOpen(opened);
          if (!opened || !trigger.current || !menu.current) return;
          const rect = trigger.current.getBoundingClientRect();
          const popup = menu.current;
          popup.style.left = `${Math.max(8, Math.min(rect.right - popup.offsetWidth, window.innerWidth - popup.offsetWidth - 8))}px`;
          popup.style.top = `${Math.max(8, rect.bottom + popup.offsetHeight + 8 > window.innerHeight ? rect.top - popup.offsetHeight - 4 : rect.bottom + 4)}px`;
          popup.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
        }}
      >
        {onEditFeatures && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              onEditFeatures();
            }}
          >
            <AdminIcon name="edit" /> Papel e permissões
          </button>
        )}
        {canReadAudit && (
          <Link
            role="menuitem"
            href={{
              pathname: "/admin/auditoria",
              query: { entity_type: "users", entity_id: user.id },
            }}
            onClick={close}
          >
            <AdminIcon name="history" /> Ver histórico
          </Link>
        )}
        {onBan && (
          <button
            type="button"
            role="menuitem"
            className={styles.userDangerAction}
            onClick={() => {
              close();
              onBan();
            }}
          >
            <AdminIcon name="ban" /> Banir usuário
          </button>
        )}
        {onUnban && (
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              onUnban();
            }}
          >
            <AdminIcon name="check" /> Desfazer banimento
          </button>
        )}
      </div>
    </>
  );
}
