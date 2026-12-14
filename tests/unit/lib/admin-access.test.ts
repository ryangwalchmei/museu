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
  canViewEntryRecords,
  canViewUsers,
  type AdminFeature,
} from "lib/admin/types";

const modules = [
  { resource: "entry_records", remove: "cancel", canView: canViewEntryRecords },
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

  test("item identifiers have independent permissions within the item panel", () => {
    const features = ["read:collection_items", "read:item_identifiers"];
    expect(canAccessAdminFeature(features, "read:item_identifiers")).toBe(true);
    for (const feature of [
      "create:item_identifiers",
      "update:item_identifiers",
      "delete:item_identifiers",
    ] as const) {
      expect(canAccessAdminFeature(features, feature)).toBe(false);
      expect(canAccessAdminFeature([...features, feature], feature)).toBe(true);
      expect(canAccessAdminFeature([feature], feature)).toBe(false);
    }
    expect(canAccessAdminFeature(features, "update:collection_items")).toBe(
      false,
    );
    expect(
      canAccessAdminFeature(["read:collection_items"], "read:item_identifiers"),
    ).toBe(false);
  });

  test("item agent roles have independent permissions within the item panel", () => {
    const features = ["read:collection_items", "read:item_agent_roles"];
    expect(canAccessAdminFeature(features, "read:item_agent_roles")).toBe(true);
    for (const feature of [
      "create:item_agent_roles",
      "update:item_agent_roles",
      "delete:item_agent_roles",
    ] as const) {
      expect(canAccessAdminFeature(features, feature)).toBe(false);
      expect(canAccessAdminFeature([...features, feature], feature)).toBe(true);
      expect(canAccessAdminFeature([feature], feature)).toBe(false);
    }
    expect(canAccessAdminFeature(features, "update:collection_items")).toBe(
      false,
    );
    expect(
      canAccessAdminFeature(["read:collection_items"], "read:item_agent_roles"),
    ).toBe(false);
  });

  test("item media have independent permissions within the item panel", () => {
    const features = ["read:collection_items", "read:item_media"];
    expect(canAccessAdminFeature(features, "read:item_media")).toBe(true);
    for (const feature of [
      "create:item_media",
      "update:item_media",
      "delete:item_media",
    ] as const) {
      expect(canAccessAdminFeature(features, feature)).toBe(false);
      expect(canAccessAdminFeature([...features, feature], feature)).toBe(true);
      expect(canAccessAdminFeature([feature], feature)).toBe(false);
    }
    expect(canAccessAdminFeature(features, "update:collection_items")).toBe(
      false,
    );
    expect(
      canAccessAdminFeature(["read:collection_items"], "read:item_media"),
    ).toBe(false);
  });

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

test("Entry receipt requires its own permission and panel read access", () => {
  expect(
    canAccessAdminFeature(["read:entry_records"], "receive:entry_records"),
  ).toBe(false);
  expect(
    canAccessAdminFeature(
      ["read:entry_records", "update:entry_records"],
      "receive:entry_records",
    ),
  ).toBe(false);
  expect(
    canAccessAdminFeature(["receive:entry_records"], "receive:entry_records"),
  ).toBe(false);
  expect(
    canAccessAdminFeature(
      ["read:entry_records", "receive:entry_records"],
      "receive:entry_records",
    ),
  ).toBe(true);
});

test("Exhibitions require independent action permissions and internal read access", () => {
  expect(canAccessAdmin(["read:exhibitions"])).toBe(true);
  expect(canAccessAdminFeature(["read:exhibitions"], "read:exhibitions")).toBe(
    true,
  );
  expect(canAccessAdmin(["read:exhibitions:public"])).toBe(false);
  expect(
    canAccessAdminFeature(["read:exhibitions:public"], "read:exhibitions"),
  ).toBe(false);

  for (const feature of [
    "create:exhibitions",
    "update:exhibitions",
    "schedule:exhibitions",
    "cancel:exhibitions",
    "delete:exhibitions",
  ] as const) {
    expect(canAccessAdminFeature(["read:exhibitions"], feature)).toBe(false);
    expect(canAccessAdminFeature([feature], feature)).toBe(false);
    expect(
      canAccessAdminFeature(["read:exhibitions:public", feature], feature),
    ).toBe(false);
    expect(canAccessAdminFeature(["read:exhibitions", feature], feature)).toBe(
      true,
    );
  }
});

test("Loans require internal read access and independent action permissions", () => {
  expect(canAccessAdmin(["read:loans"])).toBe(true);
  expect(canAccessAdminFeature(["read:loans"], "read:loans")).toBe(true);
  expect(canAccessAdminFeature(["read:exhibitions"], "read:loans")).toBe(false);
  for (const feature of [
    "create:loans",
    "update:loans",
    "cancel:loans",
  ] as const) {
    expect(canAccessAdminFeature(["read:loans"], feature)).toBe(false);
    expect(canAccessAdminFeature([feature], feature)).toBe(false);
    expect(canAccessAdminFeature(["read:loans", feature], feature)).toBe(true);
  }
});

describe("Administrative invitations", () => {
  test("Allow invitation management without requiring user-list access", () => {
    const features = ["create:user", "assign:roles"];
    expect(canAccessAdmin(features)).toBe(true);
    expect(canAccessAdminFeature(features, "create:user")).toBe(true);
    expect(canAccessAdminFeature(features, "read:user:others")).toBe(false);
  });

  test.each([
    [],
    ["create:user"],
    ["assign:roles"],
    ["create:user", "assign:roles", "banned"],
  ])("Reject incomplete or banned invitation access: %j", (...features) => {
    expect(canAccessAdminFeature(features, "create:user")).toBe(false);
  });
});
