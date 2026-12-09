import { describe, expect, test } from "@jest/globals";
import authorization from "models/authorization";
import type { User } from "models/user/types";

describe("Banned user authorization", () => {
  test("The banned marker overrides every granted feature, including dev", () => {
    const user = {
      features: [
        "banned",
        "dev",
        "ban:user",
        "read:user",
        "create:session",
        "read:documents:public",
      ],
    };
    for (const feature of user.features) {
      expect(authorization.can(user, feature)).toBe(false);
    }
  });

  test("A legacy banned_at timestamp also blocks authorization", () => {
    const user = { features: ["read:user"], banned_at: new Date() } as User;
    expect(authorization.can(user, "read:user")).toBe(false);
  });
});

describe("Ban response filtering", () => {
  test("Returns only the fields defined for the ban operation", () => {
    const record = {
      id: "user-id",
      username: "visitor",
      features: ["banned"],
      banned_at: "2026-12-09T12:00:00.000Z",
      banned_by: "actor-id",
      banned_reason: "Motivo",
      updated_at: "2026-12-09T12:00:00.000Z",
      password: "secret",
      email: "private@example.test",
      notes: "private",
    };
    expect(
      authorization.filterOutput(
        { features: ["ban:user"] },
        "ban:user",
        record,
      ),
    ).toEqual({
      id: record.id,
      username: record.username,
      features: record.features,
      banned_at: record.banned_at,
      banned_by: record.banned_by,
      banned_reason: record.banned_reason,
      updated_at: record.updated_at,
    });
  });
});
