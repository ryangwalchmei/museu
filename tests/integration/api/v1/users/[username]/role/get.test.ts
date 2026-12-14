import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/users/[username]/role", () => {
  describe("Anonymous user", () => {
    test("Cannot consult user access", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/users/example/role`,
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "assign:roles".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Cannot consult user access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/users/example/role`,
        { headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "assign:roles".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Consults the role, exclusions and effective features without exposing personal data", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["assign:roles"],
      });
      const { user } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${user.username}/role`,
        { headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: user.id,
        username: user.username,
        role_id: user.role_id,
        excluded_features: [],
        additional_features: [],
        features: user.features,
        updated_at: user.updated_at.toISOString(),
      });
      expect(response.headers.get("cache-control")).toBe(
        "private, no-store, max-age=0",
      );
    });
    test("Identifies legacy accounts without changing their features", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["assign:roles"],
      });
      const { user } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${user.username}/role`,
        { headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: user.id,
        username: user.username,
        role_id: null,
        excluded_features: [],
        additional_features: [],
        features: user.features,
        updated_at: user.updated_at.toISOString(),
      });
    });
    test("Rejects an unknown username", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["assign:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/users/missing/role`,
        { headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "O username informado não foi encontrado no sistema.",
        action: "Verifique se o username está digitado corretamente.",
        status_code: 404,
      });
    });
  });
});
