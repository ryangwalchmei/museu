import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/roles/[id]", () => {
  describe("Anonymous user", () => {
    test("Cannot access this role operation", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/00000000-0000-4000-8000-000000000000`,
        { method: "GET" },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:roles".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Cannot access this role operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/00000000-0000-4000-8000-000000000000`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:roles".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Reads a custom role", async () => {
      const created = await orchestrator.createRole({ name: "Consulta" });
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/${created.id}`,
        { headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: created.id,
        code: null,
        name: "Consulta",
        description: null,
        features: [],
        is_system: false,
        created_at: created.created_at.toISOString(),
        updated_at: created.updated_at.toISOString(),
      });
    });

    test("Rejects an invalid identifier", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:roles"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/roles/invalid`, {
        headers: { Cookie: `session_id=${session.token}` },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Identificador do papel inválido.",
        action: "Informe um UUID válido para o papel.",
        status_code: 400,
      });
    });

    test("Rejects a missing role", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/00000000-0000-4000-8000-000000000000`,
        { headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Papel não encontrado.",
        action: "Verifique se o identificador do papel está correto.",
        status_code: 404,
      });
    });
  });
});
