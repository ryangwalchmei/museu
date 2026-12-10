import { describe, expect, test } from "@jest/globals";
import { canAccessAdmin, canAccessAdminFeature } from "lib/admin/types";
import { formatAuditValue, formatAuditDate } from "lib/admin/audit-events";

describe("Audit history access and presentation", () => {
  test("Audit read alone grants access without granting other module access", () => {
    expect(canAccessAdmin(["read:audit_events"])).toBe(true);
    expect(
      canAccessAdminFeature(["read:audit_events"], "read:audit_events"),
    ).toBe(true);
    expect(
      canAccessAdminFeature(["read:collection_items"], "read:audit_events"),
    ).toBe(false);
    expect(
      canAccessAdminFeature(["read:audit_events"], "update:collection_items"),
    ).toBe(false);
    expect(canAccessAdminFeature([], "read:audit_events")).toBe(false);
  });

  test("Distinguish absent values, null, false and zero", () => {
    expect(formatAuditValue("title", undefined)).toBe("Campo ausente");
    expect(formatAuditValue("title", null)).toBe("Não informado");
    expect(formatAuditValue("title", "")).toBe("Texto vazio");
    expect(formatAuditValue("is_active", false)).toBe("Não");
    expect(formatAuditValue("production_start_year", 0)).toBe("0");
  });

  test("Translate statuses without changing ordinary text", () => {
    expect(formatAuditValue("publication_status", "draft")).toBe("Rascunho");
    expect(formatAuditValue("title", "draft")).toBe("draft");
  });

  test("Show date and time in Fortaleza", () => {
    expect(formatAuditDate("2026-12-05T02:30:00Z")).toContain("04/12/2026");
    expect(formatAuditDate("2026-12-05T02:30:00Z")).toContain("23:30:00");
  });
});
