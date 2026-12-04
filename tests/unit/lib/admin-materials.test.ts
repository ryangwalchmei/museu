import { describe, expect, test } from "@jest/globals";
import { canAccessAdmin, canAccessAdminFeature } from "lib/admin/types";
import { isMaterialRecord } from "lib/admin/client";
import { isMaterialReferenceUri } from "lib/admin/materials";

describe("Material administration", () => {
  test("allows private read and isolates management permissions", () => {
    for (const features of [["read:materials:public"], ["create:materials"]])
      expect(canAccessAdmin(features)).toBe(false);
    expect(canAccessAdmin(["read:materials"])).toBe(true);
    const features = ["read:materials", "create:materials"];
    expect(canAccessAdmin(features)).toBe(true);
    expect(canAccessAdminFeature(features, "create:materials")).toBe(true);
    for (const feature of [
      "delete:materials",
      "update:materials",
      "read:agents",
      "read:user:others",
    ] as const)
      expect(canAccessAdminFeature(features, feature)).toBe(false);
  });
  test("accepts only complete administrative records", () => {
    const material = {
      id: "id",
      name: "Madeira",
      description: null,
      reference_uri: null,
      is_active: true,
      created_at: "2026-12-02",
      updated_at: "2026-12-02",
    };
    expect(isMaterialRecord(material)).toBe(true);
    expect(isMaterialRecord({ ...material, created_at: undefined })).toBe(
      false,
    );
    expect(isMaterialRecord({ ...material, reference_uri: 123 })).toBe(false);
  });
  test.each([
    "javascript:alert(1)",
    "https:example.com",
    "ftp://example.com",
    "https://user:pass@example.com",
    "https://example.com/a b",
    "https://example.com/" + "a".repeat(2048),
  ])("rejects invalid or unsafe reference %s", (value) =>
    expect(isMaterialReferenceUri(value)).toBe(false),
  );
  test("accepts valid references after trimming", () =>
    expect(
      isMaterialReferenceUri(" https://example.com/vocabulary?material=wood "),
    ).toBe(true));
});
