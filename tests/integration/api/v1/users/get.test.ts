import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/users", () => {
  test("denies anonymous visitors", async () => {
    const response = await fetch(`${webserver.origin}/api/v1/users`);
    expect(response.status).toBe(403);
  });
  test.each([
    { features: ["read:user"] },
    { features: ["read:user:others"] },
    { features: ["read:collections", "create:collections"] },
  ])(
    "denies incomplete user-management permissions: $features",
    async ({ features }) => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features,
      });
      const response = await fetch(`${webserver.origin}/api/v1/users`, {
        headers: { Cookie: `session_id=${session.token}` },
      });
      expect(response.status).toBe(403);
    },
  );
  test("lists all users with safe fields for an authorized manager", async () => {
    const pending = await orchestrator.createUser();
    const { session, user } = await orchestrator.createAuthenticatedUser({
      features: ["read:user", "read:user:others"],
    });
    const response = await fetch(`${webserver.origin}/api/v1/users`, {
      headers: { Cookie: `session_id=${session.token}` },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const body = await response.json();
    expect(body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: pending.id,
          email: pending.email,
          features: ["read:activation_token"],
        }),
        expect.objectContaining({ id: user.id, email: user.email }),
      ]),
    );
    for (const entry of body) {
      expect(Object.keys(entry).sort()).toEqual(
        [
          "id",
          "username",
          "email",
          "phone",
          "avatar_url",
          "features",
          "banned_at",
          "deactivated_at",
          "created_at",
          "updated_at",
        ].sort(),
      );
    }
  });
});
