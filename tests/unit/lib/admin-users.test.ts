import { describe, expect, test } from "@jest/globals";
import authorization from "models/authorization";
import type { User } from "models/user/types";
import {
  canAccessAdmin,
  canAccessAdminFeature,
  type AdminUserRecord,
} from "lib/admin/types";
import {
  canBanUser,
  canUnbanUser,
  isUnbannedUserRecord,
  getUserStatus,
  isAdminUserRecord,
  isBannedUserRecord,
} from "lib/admin/users";

const record: AdminUserRecord = {
  id: "user-id",
  username: "curadoria",
  email: "curadoria@example.test",
  phone: null,
  features: ["create:session"],
  banned_at: null,
  deactivated_at: null,
  created_at: "2026-11-30T12:00:00.000Z",
  updated_at: "2026-11-30T12:00:00.000Z",
};

describe("Administrative users", () => {
  test.each([
    { features: ["read:user"], allowed: false },
    { features: ["read:user:others"], allowed: false },
    { features: ["read:collections", "create:collections"], allowed: false },
    { features: ["read:user", "read:user:others"], allowed: true },
  ])(
    "requires both user read permissions: $features",
    ({ features, allowed }) => {
      expect(canAccessAdminFeature(features, "read:user:others")).toBe(allowed);
    },
  );
  test("user managers can access the panel without gaining collection permissions", () => {
    const features = ["read:user", "read:user:others"];
    expect(canAccessAdmin(features)).toBe(true);
    for (const feature of [
      "read:collections",
      "create:collections",
      "update:collections",
      "remove:collections",
    ] as const) {
      expect(canAccessAdminFeature(features, feature)).toBe(false);
    }
  });
  test("only returns the user list allowlist, excluding credentials and private profile fields", () => {
    const viewer = {
      id: "admin-id",
      features: ["read:user", "read:user:others"],
    } as User;
    const source = {
      ...record,
      password: "secret-hash",
      password_changed_at: "private",
      cpf: "private",
      address: "private",
      notes: "private",
      banned_reason: "private",
    };
    expect(
      authorization.filterOutput(viewer, "read:user:others", [source]),
    ).toEqual([record]);
    expect(
      authorization.filterOutput(
        { ...viewer, features: ["read:user"] },
        "read:user:others",
        [source],
      ),
    ).toBeUndefined();
  });
  test("distinguishes pending, inactive, blocked and accounts without login access", () => {
    expect(getUserStatus(record)).toBe("active");
    const pending = { ...record, features: ["read:activation_token"] };
    expect(getUserStatus(pending)).toBe("pending");
    expect(
      getUserStatus({ ...pending, deactivated_at: record.created_at }),
    ).toBe("inactive");
    expect(
      getUserStatus({
        ...pending,
        deactivated_at: record.created_at,
        banned_at: record.created_at,
      }),
    ).toBe("blocked");
    expect(getUserStatus({ ...record, features: [] })).toBe("no_access");
  });
  test("validates server responses before rendering the table", () => {
    expect(isAdminUserRecord(record)).toBe(true);
    expect(isAdminUserRecord({ ...record, features: [null] })).toBe(false);
    expect(isAdminUserRecord({ ...record, email: undefined })).toBe(false);
    expect(isAdminUserRecord(null)).toBe(false);
  });
});

describe("User banning controls", () => {
  test("Requires the ban feature without unrelated collection permissions", () => {
    expect(canAccessAdminFeature(["ban:user"], "ban:user")).toBe(true);
    expect(canBanUser(["ban:user"], "moderator", record)).toBe(true);
    expect(
      canBanUser(["read:user", "read:user:others"], "moderator", record),
    ).toBe(false);
  });
  test("Protects the current user, developers and already banned accounts", () => {
    expect(canBanUser(["ban:user"], record.username, record)).toBe(false);
    expect(
      canBanUser(["ban:user"], "moderator", { ...record, features: ["dev"] }),
    ).toBe(false);
    expect(
      canBanUser(["ban:user"], "moderator", {
        ...record,
        features: ["banned"],
      }),
    ).toBe(false);
    expect(
      canBanUser(["ban:user"], "moderator", {
        ...record,
        banned_at: record.created_at,
      }),
    ).toBe(false);
    expect(canAccessAdminFeature(["banned", "ban:user"], "ban:user")).toBe(
      false,
    );
    expect(getUserStatus({ ...record, features: ["banned"] })).toBe("blocked");
  });
});

describe("Ban response validation", () => {
  test("Accepts the complete ban response and rejects incomplete results", () => {
    const response = {
      id: "user-id",
      username: "visitor",
      features: ["banned"],
      banned_at: record.created_at,
      banned_by: "actor-id",
      banned_reason: "Motivo",
      updated_at: record.updated_at,
    };
    expect(isBannedUserRecord(response)).toBe(true);
    expect(isBannedUserRecord({ ...response, banned_at: "invalid" })).toBe(
      false,
    );
    expect(isBannedUserRecord({ ...response, banned_by: undefined })).toBe(
      false,
    );
    expect(isBannedUserRecord({ ...response, features: [] })).toBe(false);
  });
});

describe("User unbanning controls", () => {
  test("Requires unban permission and a banned target", () => {
    const banned = { ...record, features: ["banned"] };
    expect(canAccessAdminFeature(["unban:user"], "unban:user")).toBe(true);
    expect(canAccessAdminFeature(["ban:user"], "unban:user")).toBe(false);
    expect(canUnbanUser(["unban:user"], banned)).toBe(true);
    expect(canUnbanUser(["ban:user"], banned)).toBe(false);
    expect(canUnbanUser(["unban:user", "banned"], banned)).toBe(false);
    expect(canUnbanUser(["unban:user"], record)).toBe(false);
    expect(
      canUnbanUser(["unban:user"], { ...record, banned_at: record.created_at }),
    ).toBe(true);
  });

  test("Rejects incomplete responses and responses that still indicate a ban", () => {
    const response = {
      id: record.id,
      username: record.username,
      features: record.features,
      banned_at: null,
      banned_by: null,
      banned_reason: null,
      updated_at: record.updated_at,
    };
    expect(isUnbannedUserRecord(response)).toBe(true);
    expect(isUnbannedUserRecord({ ...response, features: ["banned"] })).toBe(
      false,
    );
    expect(
      isUnbannedUserRecord({ ...response, banned_at: record.created_at }),
    ).toBe(false);
    expect(
      isUnbannedUserRecord({ ...response, banned_reason: undefined }),
    ).toBe(false);
    expect(isUnbannedUserRecord({ ...response, updated_at: "invalid" })).toBe(
      false,
    );
  });
});
