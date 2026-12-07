import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/acquisitions/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access acquisitions", async () => {
      const item = await orchestrator.createAcquisition();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}`,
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
          'Verifique se seu usuário possui a feature "read:acquisitions".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access acquisitions", async () => {
      const item = await orchestrator.createAcquisition();
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}`,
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
          'Verifique se seu usuário possui a feature "read:acquisitions".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:acquisitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/invalid`,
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
    test("Reject missing acquisition", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:acquisitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/00000000-0000-0000-0000-000000000000`,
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
        message: "Aquisição não encontrada.",
        action: "Verifique se o identificador da aquisição está correto.",
        status_code: 404,
      });
    });
    test("Read complete acquisition with read permission only", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}`,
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
      expect(responseBody).toEqual(JSON.parse(JSON.stringify(item)));
    });
  });
});
