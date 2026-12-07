import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/item_movements/00000000-0000-0000-0000-000000000001", () => {
  describe("Anonymous user", () => {
    test("Should not be able to read item movements", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements/00000000-0000-0000-0000-000000000001`,
        { method: "GET" },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:item_movements".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to read item movements", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements/00000000-0000-0000-0000-000000000001`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:item_movements".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Read a complete movement with read permission only", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_movements"],
      });
      const movement = await orchestrator.createItemMovement();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements/${movement.id}`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual(JSON.parse(JSON.stringify(movement)));
    });
    test("Reject an unknown movement", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_movements"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements/00000000-0000-0000-0000-000000000001`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Movimentação não encontrada.",
        action: "Verifique se o identificador da movimentação está correto.",
        status_code: 404,
      });
    });
    test("Reject an invalid movement ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_movements"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements/invalid`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });
  });
});
