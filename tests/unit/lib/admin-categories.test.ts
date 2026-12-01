import { describe, expect, test } from "@jest/globals";
import {
  canAccessAdmin,
  canAccessAdminFeature,
  type CategoryRecord,
} from "lib/admin/types";
import { getCategoryParentOptions } from "lib/admin/categories";
import { isCategoryRecord } from "lib/admin/client";

const item = (
  id: string,
  parent_id: string | null = null,
  active = true,
): CategoryRecord => ({
  id,
  parent_id,
  code: id.toUpperCase(),
  name: id,
  description: null,
  is_active: active,
  created_at: "2026-12-01T12:00:00.000Z",
  updated_at: "2026-12-01T12:00:00.000Z",
});

describe("Category administration", () => {
  test("requires administrative read plus a management permission, without granting access to other areas", () => {
    expect(canAccessAdmin(["read:categories:public"])).toBe(false);
    expect(canAccessAdmin(["read:categories"])).toBe(false);
    expect(canAccessAdmin(["create:categories"])).toBe(false);
    const features = ["read:categories", "create:categories"];
    expect(canAccessAdmin(features)).toBe(true);
    expect(canAccessAdminFeature(features, "read:categories")).toBe(true);
    expect(canAccessAdminFeature(features, "create:categories")).toBe(true);
    expect(canAccessAdminFeature(features, "update:categories")).toBe(false);
    expect(canAccessAdminFeature(features, "remove:categories")).toBe(false);
    expect(canAccessAdminFeature(features, "read:collections")).toBe(false);
    expect(canAccessAdminFeature(features, "read:user:others")).toBe(false);
  });
  test("excludes self, every descendant and inactive parents while retaining independent ancestors", () => {
    const categories = [
      item("root"),
      item("child", "root"),
      item("grandchild", "child"),
      item("other"),
      item("inactive", null, false),
    ];
    expect(
      getCategoryParentOptions(categories, "child").map((item) => item.id),
    ).toEqual(["other", "root"]);
    expect(
      getCategoryParentOptions(categories, "root").map((item) => item.id),
    ).toEqual(["other"]);
    expect(getCategoryParentOptions(categories)).toHaveLength(4);
  });
  test("handles malformed cyclic hierarchy without looping", () => {
    expect(
      getCategoryParentOptions([item("a", "b"), item("b", "a")], "a"),
    ).toEqual([]);
  });
  test("rejects public or malformed response shapes without category metadata", () => {
    expect(isCategoryRecord(item("root"))).toBe(true);
    expect(isCategoryRecord({ ...item("root"), code: undefined })).toBe(false);
    expect(isCategoryRecord({ ...item("root"), parent_id: 123 })).toBe(false);
    expect(isCategoryRecord(null)).toBe(false);
  });
});
