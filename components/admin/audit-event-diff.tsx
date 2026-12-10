import { Fragment, useMemo, useState } from "react";
import {
  getAuditSnapshotDiff,
  groupAuditDiff,
  type AuditDiffLine,
} from "lib/admin/audit-diff";
import styles from "styles/admin.module.css";

export default function AuditEventDiff({
  before,
  after,
  unavailable,
}: {
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  unavailable: boolean;
}) {
  const lines = useMemo(
    () => getAuditSnapshotDiff(before, after),
    [before, after],
  );
  const groups = useMemo(() => groupAuditDiff(lines), [lines]);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const added = lines.filter((line) => line.type === "added").length;
  const removed = lines.filter((line) => line.type === "removed").length;

  function renderLine(line: AuditDiffLine, index: number) {
    return (
      <div
        key={index}
        className={`${styles.auditCodeLine} ${line.type === "added" ? styles.auditDiffAdded : line.type === "removed" ? styles.auditDiffRemoved : ""}`}
      >
        <span className={styles.auditLineNumber} aria-hidden="true">
          {line.before}
        </span>
        <span className={styles.auditLineNumber} aria-hidden="true">
          {line.after}
        </span>
        <span aria-hidden="true">
          {line.type === "added" ? "+" : line.type === "removed" ? "−" : " "}
        </span>
        <code>
          <span className={styles.srOnly}>
            {line.type === "added"
              ? "Adicionado: "
              : line.type === "removed"
                ? "Removido: "
                : "Sem alteração: "}
          </span>
          {line.text}
        </code>
      </div>
    );
  }

  return (
    <div className={styles.auditCodeDiff}>
      <div className={styles.auditCodeHeader}>
        <strong>{unavailable ? "Dados anteriores" : "Antes → Depois"}</strong>
        {!unavailable && (
          <span
            aria-label={`${added} linhas adicionadas e ${removed} linhas removidas`}
          >
            +{added} / −{removed}
          </span>
        )}
      </div>
      {!added && !removed && !unavailable && (
        <p className={styles.auditCodeNotice}>
          Nenhuma diferença nos campos registrados.
        </p>
      )}
      <div
        className={styles.auditCodeScroll}
        tabIndex={0}
        role="region"
        aria-label="Diff dos dados em JSON; números de linha antes e depois"
      >
        {groups.map((group, index) => (
          <Fragment key={index}>
            {group.collapsed && !expanded.has(index) ? (
              <button
                type="button"
                className={styles.auditExpandLines}
                onClick={() =>
                  setExpanded((current) => new Set([...current, index]))
                }
              >
                ↕ Expandir {group.lines.length}{" "}
                {group.lines.length === 1
                  ? "linha sem alteração"
                  : "linhas sem alteração"}
              </button>
            ) : (
              group.lines.map(renderLine)
            )}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
