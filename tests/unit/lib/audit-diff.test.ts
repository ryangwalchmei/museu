import { describe, expect, test } from "@jest/globals";
import { getAuditSnapshotDiff, groupAuditDiff } from "lib/admin/audit-diff";

describe("Audit snapshot unified diff", () => {
  test("Shows line numbers and retains surrounding context", () => {
    expect(getAuditSnapshotDiff({ title: "Old" }, { title: "New" })).toEqual([
      { type: "context", text: "{", before: 1, after: 1 },
      { type: "removed", text: '  "title": "Old"', before: 2, after: null },
      { type: "added", text: '  "title": "New"', before: null, after: 2 },
      { type: "context", text: "}", before: 3, after: 3 },
    ]);
  });

  test("Diffs individual permissions while keeping their order", () => {
    const lines = getAuditSnapshotDiff(
      { features: ["read:user", "ban:user"] },
      { features: ["read:user", "unban:user"] },
    );
    expect(
      lines.filter((line) => line.type === "removed").map((line) => line.text),
    ).toEqual(['    "ban:user"']);
    expect(
      lines.filter((line) => line.type === "added").map((line) => line.text),
    ).toEqual(['    "unban:user"']);
    expect(
      lines.some(
        (line) => line.type === "context" && line.text.includes("read:user"),
      ),
    ).toBe(true);
  });

  test("Ignores object key order, but preserves changed array order and duplicates", () => {
    expect(
      getAuditSnapshotDiff(
        { a: 1, b: { c: 2, d: 3 } },
        { b: { d: 3, c: 2 }, a: 1 },
      ).every((line) => line.type === "context"),
    ).toBe(true);
    for (const [before, after] of [
      [
        ["a", "b"],
        ["b", "a"],
      ],
      [["a", "a"], ["a"]],
    ]) {
      const lines = getAuditSnapshotDiff({ values: before }, { values: after });
      expect(lines.some((line) => line.type !== "context")).toBe(true);
      expect(
        JSON.parse(
          lines
            .filter((line) => line.type !== "removed")
            .map((line) => line.text)
            .join("\n"),
        ),
      ).toEqual({ values: after });
    }
  });

  test("Distinguishes missing fields, null, false, zero and empty strings", () => {
    const before = { a: null, b: false, c: 0, d: "" };
    const after = { b: 0, c: false, d: null };
    const lines = getAuditSnapshotDiff(before, after);
    expect(
      JSON.parse(
        lines
          .filter((line) => line.type !== "added")
          .map((line) => line.text)
          .join("\n"),
      ),
    ).toEqual(before);
    expect(
      JSON.parse(
        lines
          .filter((line) => line.type !== "removed")
          .map((line) => line.text)
          .join("\n"),
      ),
    ).toEqual(after);
  });

  test("Creates new records entirely as added lines and handles empty snapshots", () => {
    expect(
      getAuditSnapshotDiff(null, { title: null }).every(
        (line) => line.type === "added" && line.before === null,
      ),
    ).toBe(true);
    expect(getAuditSnapshotDiff(null, null)).toEqual([]);
    expect(
      getAuditSnapshotDiff({}, {}).every((line) => line.type === "context"),
    ).toBe(true);
  });

  test("Collapses long unchanged stretches without hiding changes or losing lines", () => {
    const before = {
      values: Array.from({ length: 40 }, (_, i) => `value ${i}`),
    };
    const after = { values: [...before.values] };
    after.values[20] = "changed";
    const lines = getAuditSnapshotDiff(before, after);
    const groups = groupAuditDiff(lines);
    expect(groups.flatMap((group) => group.lines)).toEqual(lines);
    expect(groups.some((group) => group.collapsed)).toBe(true);
    expect(
      groups
        .filter((group) => group.collapsed)
        .every((group) => group.lines.every((line) => line.type === "context")),
    ).toBe(true);
  });

  test("Large snapshots preserve both complete versions without an unbounded matrix", () => {
    const before = { values: Array.from({ length: 1100 }, (_, i) => i) };
    const after = { values: [...before.values] };
    after.values[500] = -1;
    const lines = getAuditSnapshotDiff(before, after);
    expect(
      JSON.parse(
        lines
          .filter((line) => line.type !== "added")
          .map((line) => line.text)
          .join("\n"),
      ),
    ).toEqual(before);
    expect(
      JSON.parse(
        lines
          .filter((line) => line.type !== "removed")
          .map((line) => line.text)
          .join("\n"),
      ),
    ).toEqual(after);
  });
});
