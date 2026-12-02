import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import { randomUUID } from "node:crypto";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/agents/:agent_id", () => {
  describe("Anonymous user", () => {
    test("Should not be able to read an agent", async () => {
      const agentCreated = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/${agentCreated.id}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:agents".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to read an agent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const agentCreated = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/${agentCreated.id}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:agents".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Get active agent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const agentCreated = await orchestrator.createAnAgent({
        is_active: true,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/${agentCreated.id}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        ...agentCreated,
        created_at: agentCreated.created_at.toISOString(),
        updated_at: agentCreated.updated_at.toISOString(),
      });
    });

    test("Get inactive agent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const agentCreated = await orchestrator.createAnAgent({
        is_active: false,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/${agentCreated.id}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        ...agentCreated,
        created_at: agentCreated.created_at.toISOString(),
        updated_at: agentCreated.updated_at.toISOString(),
      });
    });

    test("Get a non-existent agent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/${randomUUID()}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Agente não encontrado.",
        action: "Verifique se o identificador do agente está correto.",
        status_code: 404,
      });
    });

    test("Get an invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/INVALID-ID`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Identificador do agente é inválido.",
        action: "Informe um identificador válido para o agente.",
        status_code: 400,
      });
    });

    test("Get a deleted agent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const { user } = await orchestrator.createAuthenticatedUser();
      const agentCreated = await orchestrator.createAnAgent();
      await database.query({
        text: "UPDATE agents SET deleted_at = now(), deleted_by = $2, is_active = false WHERE id = $1",
        values: [agentCreated.id, user.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/${agentCreated.id}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Agente não encontrado.",
        action: "Verifique se o identificador do agente está correto.",
        status_code: 404,
      });
    });
  });
});
