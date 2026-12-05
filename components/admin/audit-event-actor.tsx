import { useState } from "react";
import type { AuditEventRecord } from "lib/admin/audit-events";
import styles from "styles/admin.module.css";

export default function AuditEventActor({
  event,
}: {
  event: AuditEventRecord;
}) {
  const [feedback, setFeedback] = useState("");

  async function copyId() {
    if (!event.actor_user_id) return;

    try {
      await navigator.clipboard.writeText(event.actor_user_id);
      setFeedback("ID copiado.");
    } catch {
      setFeedback("Não foi possível copiar o ID. Tente novamente.");
    }
  }

  if (event.actor_type !== "user")
    return event.actor_type === "migration" ? "Migration" : "Sistema";

  return (
    <span className={styles.auditActor}>
      <span>
        Usuário ·{" "}
        {event.actor_user_id ? (
          <button
            type="button"
            className={styles.auditActorUsername}
            onClick={copyId}
            title="Copiar ID do usuário"
            aria-label={`${event.actor_username ?? "Usuário indisponível"}: copiar ID do usuário`}
          >
            {event.actor_username ?? "Usuário indisponível"}
          </button>
        ) : (
          (event.actor_username ?? "Usuário indisponível")
        )}
      </span>
      <span role="status">{feedback}</span>
    </span>
  );
}
