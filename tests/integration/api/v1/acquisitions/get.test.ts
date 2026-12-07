import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/acquisitions", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access acquisitions", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:acquisitions".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access acquisitions", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
        method: "GET",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:acquisitions".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Filter acquisitions by number, status and method", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:acquisitions"],
      });
      const item = await orchestrator.createAcquisition(
        { method: "purchase" },
        user.id,
      );
      await orchestrator.createAcquisition();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions?status=draft&method=purchase&search=${item.acquisition_number}`,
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
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(responseBody).toEqual([JSON.parse(JSON.stringify(item))]);
    });
    test("Reject invalid status", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:acquisitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions?status=invalid`,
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
        message: "O campo status é inválido.",
        action: "Informe draft, approved ou cancelled.",
        status_code: 400,
      });
    });
    test("Reject duplicated search", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:acquisitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions?search=a&search=b`,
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
        message: "O campo search é inválido.",
        action: "Informe um texto de até 100 caracteres.",
        status_code: 400,
      });
    });
    test("Reject excessive limit", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:acquisitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions?limit=101`,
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
        message: "O campo limit é inválido.",
        action: "Informe um inteiro entre 1 e 100.",
        status_code: 400,
      });
    });
  });
});
