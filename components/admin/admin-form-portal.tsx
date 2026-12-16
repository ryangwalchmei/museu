import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import styles from "styles/admin.module.css";

export default function AdminFormPortal({ children }: { children: ReactNode }) {
  // Keep forms separate in the DOM while inheriting the panel's theme and styles.
  const container = document.querySelector(`.${styles.shell}`) ?? document.body;
  return createPortal(
    <div onSubmit={(event) => event.stopPropagation()}>{children}</div>,
    container,
  );
}
