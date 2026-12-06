import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import type { Agent } from "models/core/agent";
import { randomUUID } from "node:crypto";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("DELETE /api/v1/agents/:agent_id", () => {
  describe("Anonymous user", () => {
    test("Should not be able to delete an agent", async () => {
      const agentCreated = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/${agentCreated.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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
        action: 'Verifique se seu usuário possui a feature "delete:agents".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to delete an agent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const agentCreated = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/${agentCreated.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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
        action: 'Verifique se seu usuário possui a feature "delete:agents".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Delete active agent", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:agents"],
      });
      const agentCreated = await orchestrator.createAnAgent({
        is_active: true,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/${agentCreated.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      expect(response.status).toBe(204);
      expect(await response.text()).toBe("");
      const agentStored = await database.query<Agent>({
        text: `
          SELECT
            *
          FROM
            agents
          WHERE
            id = $1
          ;
        `,
        values: [agentCreated.id],
      });
      expect(agentStored.rowCount).toBe(1);
      expect(agentStored.rows[0]).toEqual({
        ...agentCreated,
        is_active: false,
        deleted_at: expect.any(Date),
        updated_at: expect.any(Date),
        deleted_by: user.id,
      });
      expect(agentStored.rows[0].updated_at).toEqual(
        agentStored.rows[0].deleted_at,
      );
    });

    test("Delete inactive agent", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:agents"],
      });
      const agentCreated = await orchestrator.createAnAgent({
        is_active: false,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/${agentCreated.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      expect(response.status).toBe(204);
      expect(await response.text()).toBe("");
      const agentStored = await database.query<Agent>({
        text: `
          SELECT
            *
          FROM
            agents
          WHERE
            id = $1
          ;
        `,
        values: [agentCreated.id],
      });
      expect(agentStored.rowCount).toBe(1);
      expect(agentStored.rows[0]).toEqual({
        ...agentCreated,
        is_active: false,
        deleted_at: expect.any(Date),
        updated_at: expect.any(Date),
        deleted_by: user.id,
      });
      expect(agentStored.rows[0].updated_at).toEqual(
        agentStored.rows[0].deleted_at,
      );
    });

    test("Delete a non-existent agent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:agents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/${randomUUID()}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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

    test("Delete an invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:agents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/INVALID-ID`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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

    test("Preserve deletion audit on repeated deletion", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:agents"],
      });
      const agentCreated = await orchestrator.createAnAgent();
      const firstResponse = await fetch(
        `${webserver.origin}/api/v1/agents/${agentCreated.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      expect(firstResponse.status).toBe(204);
      const firstStored = await database.query<Agent>({
        text: `
          SELECT
            *
          FROM
            agents
          WHERE
            id = $1
          ;
        `,
        values: [agentCreated.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/${agentCreated.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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
      const secondStored = await database.query<Agent>({
        text: `
          SELECT
            *
          FROM
            agents
          WHERE
            id = $1
          ;
        `,
        values: [agentCreated.id],
      });
      expect(secondStored.rows[0]).toEqual(firstStored.rows[0]);
    });
  });
});
