import { describe, expect, test } from "@jest/globals";
import { canAccessAdmin, canAccessAdminFeature } from "lib/admin/types";
import {
  canDelegateFeature,
  canEditRole,
  canManageCurrentAccess,
  canManageUserRole,
  isRoleRecord,
  isUserRoleRecord,
  type RoleRecord,
} from "lib/admin/roles";

const role: RoleRecord = {
  id: "role-id",
  code: null,
  name: "Consulta",
  description: null,
  features: ["read:documents"],
  is_system: false,
  created_at: "2026-12-10T10:00:00.000Z",
  updated_at: "2026-12-10T10:00:00.000Z",
};

describe("Role management in the admin UI", () => {
  test("Read access opens the panel without granting write or assignment access", () => {
    expect(canAccessAdmin(["read:roles"])).toBe(true);
    expect(canAccessAdminFeature(["read:roles"], "read:roles")).toBe(true);
    for (const feature of [
      "create:roles",
      "update:roles",
      "assign:roles",
    ] as const) {
      expect(canAccessAdminFeature(["read:roles"], feature)).toBe(false);
      expect(canAccessAdminFeature([feature], feature)).toBe(false);
      expect(canAccessAdminFeature(["read:roles", feature], feature)).toBe(
        true,
      );
    }
  });
  test("Technical features require dev as well as the feature itself", () => {
    expect(canDelegateFeature(["read:migrations"], "read:migrations")).toBe(
      false,
    );
    expect(canDelegateFeature(["dev"], "read:migrations")).toBe(false);
    expect(
      canDelegateFeature(["dev", "read:migrations"], "read:migrations"),
    ).toBe(true);
    expect(canDelegateFeature(["dev", "banned"], "banned")).toBe(false);
    expect(
      canDelegateFeature(["read:activation_token"], "read:activation_token"),
    ).toBe(false);
  });
  test("Cannot edit a role with permissions outside the viewer's access", () => {
    expect(canEditRole(["read:roles", "update:roles"], role)).toBe(false);
    expect(
      canEditRole(["read:roles", "update:roles", "read:documents"], role),
    ).toBe(true);
    expect(
      canEditRole(["read:roles", "update:roles", "read:documents"], {
        ...role,
        is_system: true,
      }),
    ).toBe(false);
    expect(
      canEditRole(["read:roles", "update:roles", "banned"], {
        ...role,
        features: [],
      }),
    ).toBe(false);
  });
  test("Excluded technical permissions cannot hide a protected account", () => {
    const features = ["read:roles", "assign:roles"];
    const access = {
      id: "user-id",
      username: "user",
      role_id: role.id,
      features: [],
      excluded_features: ["dev"],
      updated_at: role.updated_at,
    };
    expect(canManageUserRole(features)).toBe(true);
    expect(
      canManageCurrentAccess(features, access, [
        { ...role, features: ["dev"] },
      ]),
    ).toBe(false);
    expect(canManageCurrentAccess(features, access, [])).toBe(false);
    expect(
      canManageCurrentAccess([...features, "dev"], access, [
        { ...role, features: ["dev"] },
      ]),
    ).toBe(true);
  });
  test("Legacy system flags are not permissions the actor must delegate", () => {
    expect(
      canManageCurrentAccess(
        ["read:roles", "assign:roles", "read:documents"],
        {
          id: "user-id",
          username: "user",
          role_id: null,
          features: ["read:documents", "banned"],
          excluded_features: [],
          updated_at: role.updated_at,
        },
        [],
      ),
    ).toBe(true);
  });
  test("Rejects malformed API responses", () => {
    expect(isRoleRecord(role)).toBe(true);
    expect(isRoleRecord({ ...role, features: [null] })).toBe(false);
    expect(isRoleRecord({ ...role, code: "other" })).toBe(false);
    expect(
      isUserRoleRecord({
        id: "id",
        username: "user",
        role_id: null,
        excluded_features: [],
        features: [],
        updated_at: role.updated_at,
      }),
    ).toBe(true);
    expect(
      isUserRoleRecord({
        id: "id",
        username: "user",
        role_id: null,
        excluded_features: "dev",
        features: [],
        updated_at: role.updated_at,
      }),
    ).toBe(false);
  });
});
