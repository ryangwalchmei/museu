import { describe, expect, test } from "@jest/globals";
import authorization from "models/authorization";
import { featureCatalog } from "models/authorization/feature-catalog";

const invitation = {
  id: "invitation-id",
  email: "invited@example.com",
  role_id: "role-id",
  additional_features: ["read:collections"],
  excluded_features: ["read:agents"],
  invited_by: "actor-id",
  expires_at: "2026-12-16T12:00:00.000Z",
  last_sent_at: "2026-12-14T12:00:00.000Z",
  accepted_at: null,
  accepted_user_id: null,
  revoked_at: null,
  revoked_by: null,
  created_at: "2026-12-14T12:00:00.000Z",
  token: "secret-token",
  token_hash: "secret-hash",
  invited_features: ["dev"],
  attempts: 4,
  send_count: 5,
  future_private_field: "must never leave the API",
};

const expectedInvitation = {
  id: "invitation-id",
  email: "invited@example.com",
  role_id: "role-id",
  additional_features: ["read:collections"],
  excluded_features: ["read:agents"],
  invited_by: "actor-id",
  expires_at: "2026-12-16T12:00:00.000Z",
  last_sent_at: "2026-12-14T12:00:00.000Z",
  accepted_at: null,
  accepted_user_id: null,
  revoked_at: null,
  revoked_by: null,
  created_at: "2026-12-14T12:00:00.000Z",
};

describe("Invitation output allowlists", () => {
  test("Filter an administrative invitation and reject unexpected fields", () => {
    const actor = { features: ["create:user", "assign:roles"] };
    expect(
      authorization.filterOutput(actor, "create:user", invitation),
    ).toEqual(expectedInvitation);
  });

  test("Filter every invitation in a list", () => {
    const actor = { features: ["create:user", "assign:roles"] };
    expect(
      authorization.filterOutput(actor, "create:user", [invitation]),
    ).toEqual([expectedInvitation]);
  });

  test("Do not expose invitations without assignment permission", () => {
    expect(
      authorization.filterOutput(
        { features: ["create:user"] },
        "create:user",
        invitation,
      ),
    ).toBeUndefined();
  });

  test("Do not expose invitations without creation permission", () => {
    expect(
      authorization.filterOutput(
        { features: ["assign:roles"] },
        "create:user",
        invitation,
      ),
    ).toBeUndefined();
  });

  test("Do not expose invitations to a banned user", () => {
    expect(
      authorization.filterOutput(
        { features: ["create:user", "assign:roles", "banned"] },
        "create:user",
        invitation,
      ),
    ).toBeUndefined();
  });

  test("Expose only email and expiration after token validation", () => {
    expect(
      authorization.filterOutput(
        { features: ["read:invitation_token"] },
        "read:invitation_token",
        invitation,
      ),
    ).toEqual({
      email: "invited@example.com",
      expires_at: "2026-12-16T12:00:00.000Z",
    });
  });

  test("Expose only the created account identification after acceptance", () => {
    expect(
      authorization.filterOutput(
        { features: ["accept:invitation_token"] },
        "accept:invitation_token",
        {
          ...invitation,
          id: "user-id",
          username: "invited_user",
          password: "password-hash",
          cpf: "private",
          address: "private",
        },
      ),
    ).toEqual({ id: "user-id", username: "invited_user" });
  });

  test("Public output contexts are internal and not role permissions", () => {
    expect(featureCatalog["read:invitation_token"].kind).toBe("system");
    expect(featureCatalog["accept:invitation_token"].kind).toBe("system");
    expect(
      authorization.filterOutput(
        { features: [] },
        "read:invitation_token",
        invitation,
      ),
    ).toBeUndefined();
    expect(
      authorization.filterOutput(
        { features: [] },
        "accept:invitation_token",
        invitation,
      ),
    ).toBeUndefined();
  });
});

describe("Invitation input allowlist", () => {
  test("Accept individual overrides without accepting account credentials or raw features", () => {
    const input = {
      email: "invite@example.com",
      role_id: "role-id",
      additional_features: ["read:collections"],
      excluded_features: ["read:agents"],
      password: "secret",
      features: ["dev"],
      invited_by: "someone-else",
      token_hash: "forged",
    };
    expect(
      authorization.filterInput(
        { features: ["create:user", "assign:roles"] },
        "create:user",
        input,
      ),
    ).toEqual({
      email: "invite@example.com",
      role_id: "role-id",
      additional_features: ["read:collections"],
      excluded_features: ["read:agents"],
    });
    expect(
      authorization.filterInput(
        { features: ["create:user"] },
        "create:user",
        input,
      ),
    ).toEqual({});
  });
});
