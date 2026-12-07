import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/item_movements", () => {
  describe("Anonymous user", () => {
    test("Should not be able to read item movements", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements`,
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
        `${webserver.origin}/api/v1/item_movements`,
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
    test("Filter by item and return complete movement records", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_movements"],
      });
      const movement = await orchestrator.createItemMovement();
      await orchestrator.createItemMovement();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements?item_id=${movement.item_id}`,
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
      expect(responseBody).toEqual([JSON.parse(JSON.stringify(movement))]);
    });
    test("Reject a repeated item filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_movements"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements?item_id=x&item_id=y`,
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
        message: "O campo item_id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });
    test("Reject an invalid history filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_movements"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements?include_voided=yes`,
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
        message: "O campo include_voided é inválido.",
        action: "Informe true ou false.",
        status_code: 400,
      });
    });
  });
});
