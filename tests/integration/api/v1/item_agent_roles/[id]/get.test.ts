import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import itemAgentRole from "models/core/item-agent-role";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/item_agent_roles/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item agent roles", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles/00000000-0000-0000-0000-000000000000`,
        { method: "GET", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:item_agent_roles".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access item agent roles", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles/00000000-0000-0000-0000-000000000000`,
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
          'Verifique se seu usuário possui a feature "read:item_agent_roles".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Read a participation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_agent_roles"],
      });
      const existing = await orchestrator.createItemAgentRole();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles/${existing.id}`,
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
      expect(responseBody).toEqual({
        id: existing.id,
        item_id: existing.item_id,
        agent_id: existing.agent_id,
        role: existing.role,
        attribution_status: existing.attribution_status,
        start_year: existing.start_year,
        end_year: existing.end_year,
        date_description: existing.date_description,
        source_document_id: existing.source_document_id,
        notes: existing.notes,
        created_at: existing.created_at.toISOString(),
        updated_at: existing.updated_at.toISOString(),
        deleted_at: existing.deleted_at,
        deleted_by: existing.deleted_by,
      });
    });
    test("Exclude logically deleted participations", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_agent_roles"],
      });
      const existing = await orchestrator.createItemAgentRole();
      await itemAgentRole.softDelete(
        existing.id,
        user.id,
        "Atribuição incorreta",
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles/${existing.id}`,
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
        message: "Participação do agente não encontrada.",
        action: "Verifique se o identificador está correto.",
        status_code: 404,
      });
    });
    test("Reject invalid ID filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_agent_roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles/invalid`,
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
        action: "Informe um UUID válido para id.",
        status_code: 400,
      });
    });
  });
});
