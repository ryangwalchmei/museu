import ProfileAvatar from "components/profile-avatar";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export default function AccountMenu({
  username,
  email,
  avatarUrl,
  loggingOut,
  onNavigate,
  onLogout,
}: {
  username: string;
  email: string;
  avatarUrl?: string | null;
  loggingOut: boolean;
  onNavigate: () => void;
  onLogout: () => Promise<void>;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const firstFocus = useRef<"first" | "last">("first");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function dismiss() {
      menu.current?.hidePopover();
    }
    window.addEventListener("resize", dismiss);
    return () => window.removeEventListener("resize", dismiss);
  }, []);

  function close() {
    menu.current?.hidePopover();
    trigger.current?.focus();
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        '[role="menuitem"]:not(:disabled)',
      ),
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
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
      }
      close();
    }
  }

  return (
    <div className={styles.account}>
      <button
        ref={trigger}
        type="button"
        className={styles.accountTrigger}
        aria-label={`Menu da conta de ${username}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        popoverTarget={id}
        title="Menu da conta"
        disabled={loggingOut}
        aria-busy={loggingOut}
        onClick={() => {
          firstFocus.current = "first";
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            firstFocus.current = event.key === "ArrowUp" ? "last" : "first";
            menu.current?.showPopover();
          }
        }}
      >
        <span
          className={`${styles.avatar} ${styles.accountAvatar}`}
          aria-hidden="true"
        >
          <ProfileAvatar username={username} avatarUrl={avatarUrl} />
        </span>
        <span className={styles.accountName}>
          <strong title={username}>{username}</strong>
          <small title={loggingOut ? undefined : email}>
            {loggingOut ? "Saindo da conta…" : email}
          </small>
        </span>
        <span className={styles.accountChevron}>
          <AdminIcon name="chevron" />
        </span>
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        aria-label="Opções da conta"
        className={styles.accountPopover}
        onKeyDown={navigate}
        onToggle={(event) => {
          const opened = event.newState === "open";
          setOpen(opened);
          if (!opened || !trigger.current || !menu.current) return;
          const rect = trigger.current.getBoundingClientRect();
          const popup = menu.current;
          popup.style.left = `${Math.max(12, Math.min(rect.left, window.innerWidth - popup.offsetWidth - 12))}px`;
          popup.style.top = `${Math.max(12, rect.top - popup.offsetHeight - 10)}px`;
          const items = popup.querySelectorAll<HTMLElement>(
            '[role="menuitem"]:not(:disabled)',
          );
          items[firstFocus.current === "last" ? items.length - 1 : 0]?.focus();
        }}
      >
        <div className={styles.accountPopoverHeader} role="presentation">
          <span className={styles.accountPopoverAvatar} aria-hidden="true">
            <ProfileAvatar username={username} avatarUrl={avatarUrl} />
          </span>
          <div>
            <span>SUA CONTA</span>
            <strong title={username}>{username}</strong>
          </div>
        </div>
        <Link
          role="menuitem"
          href="/conta"
          className={styles.accountMenuItem}
          onClick={() => {
            close();
            onNavigate();
          }}
        >
          <span className={styles.accountMenuIcon} aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="8" r="3.5" />
              <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
            </svg>
          </span>
          <span className={styles.accountMenuText}>
            <strong>Minha conta</strong>
            <small>Perfil e permissões</small>
          </span>
          <span className={styles.accountMenuArrow} aria-hidden="true">
            <AdminIcon name="chevron" />
          </span>
        </Link>
        <div className={styles.accountMenuDivider} role="separator" />
        <button
          type="button"
          role="menuitem"
          className={`${styles.accountMenuItem} ${styles.accountMenuLogout}`}
          disabled={loggingOut}
          onClick={() => {
            close();
            void onLogout();
          }}
        >
          <span className={styles.accountMenuIcon} aria-hidden="true">
            <AdminIcon name="logout" />
          </span>
          <span>{loggingOut ? "Saindo..." : "Sair da conta"}</span>
        </button>
      </div>
    </div>
  );
}
