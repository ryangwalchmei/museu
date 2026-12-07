import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";
beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});
describe("GET /api/v1/acquisition_items", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access acquisition items", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items`,
        {
          method: "GET",
          headers: { "Content-Type": "application/json" },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:acquisition_items".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access acquisition items", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:acquisition_items".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Filter by acquisition and item and include complete records", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:acquisition_items"],
      });
      const item = await orchestrator.createAcquisitionItem();
      await orchestrator.createAcquisitionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items?acquisition_id=${item.acquisition_id}&item_id=${item.item_id}`,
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
      expect(responseBody).toEqual([JSON.parse(JSON.stringify(item))]);
    });
    test("Reject invalid history filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:acquisition_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items?include_voided=invalid`,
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
    test("Reject repeated acquisition filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:acquisition_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items?acquisition_id=a&acquisition_id=b`,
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
        message: "O campo acquisition_id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });
  });
});
