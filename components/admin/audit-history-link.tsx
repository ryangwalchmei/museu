import Link from "next/link";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export default function AuditHistoryLink({
  entity,
  id,
  allowed,
}: {
  entity: string;
  id: string;
  allowed: boolean;
}) {
  if (!allowed) return null;

  return (
    <Link
      href={{
        pathname: "/admin/auditoria",
        query: { entity_type: entity, entity_id: id },
      }}
      className={styles.editLink}
      aria-label={`Ver histórico do registro ${id}`}
    >
      <AdminIcon name="history" />
      Ver histórico
    </Link>
  );
}
