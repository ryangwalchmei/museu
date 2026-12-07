import { useRef, useState } from "react";
import type { AgentRecord } from "lib/admin/types";
import AdminDialog from "./admin-dialog";
import AgentForm from "./agent-form";
import styles from "styles/admin.module.css";

export default function AgentCreateDialog({
  initialName,
  contextLabel = "entrada",
  onClose,
  onSaved,
}: {
  initialName: string;
  contextLabel?: string;
  onClose: () => void;
  onSaved: (agent: AgentRecord) => void;
}) {
  const focusRef = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);

  return (
    <AdminDialog
      titleId="entry-agent-title"
      initialFocus={focusRef}
      busy={busy}
      onClose={onClose}
    >
      <div className={styles.formBody}>
        <h2 id="entry-agent-title" ref={focusRef} tabIndex={-1}>
          Cadastrar agente
        </h2>
        <p>
          Ao salvar, o agente será selecionado na {contextLabel}. Os dados já
          preenchidos serão mantidos.
        </p>
      </div>
      <AgentForm
        initialName={initialName}
        onSaved={onSaved}
        onCancel={onClose}
        onBusyChange={setBusy}
      />
    </AdminDialog>
  );
}
