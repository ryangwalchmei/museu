export interface AuditDiffLine {
  type: "context" | "removed" | "added";
  text: string;
  before: number | null;
  after: number | null;
}

function snapshotLines(snapshot: Record<string, unknown> | null): string[] {
  if (snapshot === null) return [];
  return JSON.stringify(
    snapshot,
    (_key, value) => {
      if (!value || typeof value !== "object" || Array.isArray(value))
        return value;
      return Object.fromEntries(
        Object.keys(value)
          .sort()
          .map((key) => [key, value[key]]),
      );
    },
    2,
  ).split("\n");
}

export function getAuditSnapshotDiff(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): AuditDiffLine[] {
  const previous = snapshotLines(before);
  const next = snapshotLines(after);
  const lines: AuditDiffLine[] = [];
  let left = 0;
  let right = 0;

  function append(type: AuditDiffLine["type"]) {
    lines.push({
      type,
      text: type === "added" ? next[right] : previous[left],
      before: type === "added" ? null : left + 1,
      after: type === "removed" ? null : right + 1,
    });
    if (type !== "removed") right++;
    if (type !== "added") left++;
  }

  // Limit memory for unusually large snapshots; keep their common edges intact.
  if (previous.length * next.length > 1_000_000) {
    while (
      left < previous.length &&
      right < next.length &&
      previous[left] === next[right]
    )
      append("context");
    let suffix = 0;
    while (
      previous.length - suffix > left &&
      next.length - suffix > right &&
      previous[previous.length - suffix - 1] === next[next.length - suffix - 1]
    )
      suffix++;
    while (left < previous.length - suffix) append("removed");
    while (right < next.length - suffix) append("added");
    while (left < previous.length) append("context");
    return lines;
  }

  const lengths = Array.from(
    { length: previous.length + 1 },
    () => new Uint32Array(next.length + 1),
  );
  for (let i = previous.length - 1; i >= 0; i--) {
    for (let j = next.length - 1; j >= 0; j--) {
      lengths[i][j] =
        previous[i] === next[j]
          ? lengths[i + 1][j + 1] + 1
          : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }
  while (left < previous.length || right < next.length) {
    if (
      left < previous.length &&
      right < next.length &&
      previous[left] === next[right]
    )
      append("context");
    else if (
      left < previous.length &&
      (right === next.length ||
        lengths[left + 1][right] >= lengths[left][right + 1])
    )
      append("removed");
    else append("added");
  }
  return lines;
}

export function groupAuditDiff(lines: AuditDiffLine[]) {
  const groups: { lines: AuditDiffLine[]; collapsed: boolean }[] = [];
  let index = 0;
  while (index < lines.length) {
    if (lines[index].type !== "context") {
      groups.push({ lines: [lines[index++]], collapsed: false });
      continue;
    }
    const start = index;
    while (index < lines.length && lines[index].type === "context") index++;
    const end = index;
    const leading = start === 0 ? 0 : 3;
    const trailing = end === lines.length ? 0 : 3;
    const run = lines.slice(start, end);
    if (run.length <= leading + trailing + 1) {
      groups.push({ lines: run, collapsed: false });
    } else {
      groups.push({ lines: run.slice(0, leading), collapsed: false });
      groups.push({
        lines: run.slice(leading, run.length - trailing),
        collapsed: true,
      });
      groups.push({
        lines: trailing ? run.slice(-trailing) : [],
        collapsed: false,
      });
    }
  }
  return groups.filter((group) => group.lines.length);
}
