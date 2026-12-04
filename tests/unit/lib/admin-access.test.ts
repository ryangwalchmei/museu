import { describe, expect, test } from "@jest/globals";
import {
  canAccessAdmin,
  canAccessAdminFeature,
  canEditUserFeatures,
  canViewCollections,
  canViewCollectionItems,
  canViewCategories,
  canViewLocations,
  canViewAgents,
  canViewMaterials,
  canViewMedia,
  canViewDocuments,
  canViewUsers,
  type AdminFeature,
} from "lib/admin/types";

const modules = [
  {
    resource: "collection_items",
    remove: "delete",
    canView: canViewCollectionItems,
  },
  { resource: "collections", remove: "remove", canView: canViewCollections },
  { resource: "categories", remove: "remove", canView: canViewCategories },
  { resource: "locations", remove: "delete", canView: canViewLocations },
  { resource: "agents", remove: "delete", canView: canViewAgents },
  { resource: "materials", remove: "delete", canView: canViewMaterials },
  { resource: "media", remove: "delete", canView: canViewMedia },
  { resource: "documents", remove: "delete", canView: canViewDocuments },
] as const;

describe("Administrative read-only access", () => {
  test.each(modules)(
    "$resource: read grants panel access without write access",
    ({ resource, remove, canView }) => {
      const read = `read:${resource}` as AdminFeature;
      const features = [read];
      expect(canView(features)).toBe(true);
      expect(canAccessAdmin(features)).toBe(true);
      expect(canAccessAdminFeature(features, read)).toBe(true);
      for (const action of ["create", "update", remove]) {
        const permission = `${action}:${resource}` as AdminFeature;
        expect(canAccessAdminFeature(features, permission)).toBe(false);
        expect(
          canAccessAdminFeature([...features, permission], permission),
        ).toBe(true);
        expect(canAccessAdminFeature([permission], permission)).toBe(false);
      }
      for (const other of modules.filter(
        (item) => item.resource !== resource,
      )) {
        expect(other.canView(features)).toBe(false);
        expect(canAccessAdminFeature(features, `read:${other.resource}`)).toBe(
          false,
        );
      }
    },
  );

  test.each(modules)(
    "$resource: public read does not grant administrative access",
    ({ resource, canView }) => {
      const features = [`read:${resource}:public`];
      expect(canView(features)).toBe(false);
      expect(canAccessAdmin(features)).toBe(false);
      expect(canAccessAdminFeature(features, `read:${resource}`)).toBe(false);
    },
  );

  test("user listing requires reading other users and does not allow feature editing", () => {
    const features = ["read:user", "read:user:others"];
    expect(canViewUsers(features)).toBe(true);
    expect(canAccessAdmin(features)).toBe(true);
    expect(canAccessAdminFeature(features, "read:user:others")).toBe(true);
    expect(canAccessAdminFeature(features, "update:user:others")).toBe(false);
    expect(canEditUserFeatures(features)).toBe(false);
    expect(canAccessAdmin(["read:user"])).toBe(false);
    expect(canAccessAdmin(["read:user:others"])).toBe(false);
    expect(canAccessAdmin([])).toBe(false);
  });
});
