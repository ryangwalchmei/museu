import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import itemAgentRole from "models/core/item-agent-role";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("DELETE /api/v1/item_agent_roles/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item agent roles", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles/00000000-0000-0000-0000-000000000000`,
        { method: "DELETE", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "delete:item_agent_roles".',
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
          method: "DELETE",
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
          'Verifique se seu usuário possui a feature "delete:item_agent_roles".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Soft delete with responsible user and audit justification", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_agent_roles"],
      });
      const existing = await orchestrator.createItemAgentRole();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles/${existing.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Atribuição incorreta" }),
        },
      );
      expect(response.status).toBe(204);
      expect(await response.text()).toBe("");
      const result = await database.query({
        text: "SELECT * FROM item_agent_roles WHERE id=$1",
        values: [existing.id],
      });
      expect(result.rows[0]).toEqual({
        ...existing,
        deleted_at: expect.any(Date),
        deleted_by: user.id,
        updated_at: expect.any(Date),
      });
      const audit = await database.query({
        text: "SELECT * FROM audit_events WHERE entity_type='item_agent_roles' AND entity_id=$1 AND action='soft_delete'",
        values: [existing.id],
      });
      expect(audit.rows).toHaveLength(1);
      expect(audit.rows[0].reason).toBe("Atribuição incorreta");
      expect(audit.rows[0].actor_user_id).toBe(user.id);
    });
    test("Require justification and retain participation after rejection", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_agent_roles"],
      });
      const existing = await orchestrator.createItemAgentRole();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles/${existing.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "   " }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Justificativa obrigatória.",
        action: "Informe o motivo da operação.",
        status_code: 400,
      });
      expect(await itemAgentRole.findOneById(existing.id)).toEqual(existing);
      const audit = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_type='item_agent_roles' AND entity_id=$1 AND action='soft_delete'",
        values: [existing.id],
      });
      expect(audit.rows).toEqual([]);
    });

    test("Reject repeated deletion", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_agent_roles"],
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
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Repetição" }),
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
    test("Read permission does not grant write access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_agent_roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles/00000000-0000-0000-0000-000000000000`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "delete:item_agent_roles".',
        status_code: 403,
      });
    });
  });
});
