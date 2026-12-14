import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/users", () => {
  describe("Anonymous user", () => {
    test("Cannot create an account without an invitation", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "public_signup" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:user".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Cannot create another account", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/users`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:user".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Must invite the user instead of setting their password", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:user"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/users`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "O cadastro de usuários requer um convite.",
        action: "Envie um convite para que o usuário conclua seu cadastro.",
        status_code: 403,
      });
    });
  });
});
