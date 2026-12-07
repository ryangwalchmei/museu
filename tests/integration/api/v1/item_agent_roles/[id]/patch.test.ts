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

describe("PATCH /api/v1/item_agent_roles/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item agent roles", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles/00000000-0000-0000-0000-000000000000`,
        { method: "PATCH", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:item_agent_roles".',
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
          method: "PATCH",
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
          'Verifique se seu usuário possui a feature "update:item_agent_roles".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Update attribution and record audit snapshots", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_agent_roles"],
      });
      const existing = await orchestrator.createItemAgentRole();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            attribution_status: "uncertain",
            notes: "Revisão de autoria",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: existing.id,
        item_id: existing.item_id,
        agent_id: existing.agent_id,
        role: existing.role,
        start_year: existing.start_year,
        end_year: existing.end_year,
        date_description: existing.date_description,
        source_document_id: existing.source_document_id,
        created_at: existing.created_at.toISOString(),
        deleted_at: existing.deleted_at,
        deleted_by: existing.deleted_by,
        attribution_status: "uncertain",
        notes: "Revisão de autoria",
        updated_at: expect.any(String),
      });
      const events = await database.query({
        text: "SELECT * FROM audit_events WHERE entity_type='item_agent_roles' AND entity_id=$1 AND action='update'",
        values: [existing.id],
      });
      expect(events.rows).toHaveLength(1);
      expect(events.rows[0].before_data.attribution_status).toBe("confirmed");
      expect(events.rows[0].after_data.attribution_status).toBe("uncertain");
      expect(events.rows[0].actor_user_id).toBe(user.id);
    });
    test("Reject partial year change conflicting with stored interval", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_agent_roles"],
      });
      const existing = await orchestrator.createItemAgentRole({
        start_year: 1900,
        end_year: 1950,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ start_year: 2000 }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O intervalo de anos é inválido.",
        action: "Informe o ano final maior ou igual ao ano inicial.",
        status_code: 400,
      });
    });
    test("Clear optional fields explicitly", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_agent_roles"],
      });
      const existing = await orchestrator.createItemAgentRole({
        start_year: 1900,
        end_year: 1950,
        notes: "Nota",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            start_year: null,
            end_year: null,
            notes: null,
          }),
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
        date_description: existing.date_description,
        source_document_id: existing.source_document_id,
        created_at: existing.created_at.toISOString(),
        deleted_at: existing.deleted_at,
        deleted_by: existing.deleted_by,
        start_year: null,
        end_year: null,
        notes: null,
        updated_at: expect.any(String),
      });
    });
    test("Reject empty update", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_agent_roles"],
      });
      const existing = await orchestrator.createItemAgentRole();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nenhum dado foi enviado para atualização.",
        action: "Preencha os campos requeridos e tente novamente.",
        status_code: 400,
      });
    });
    test("Reject update of deleted participation", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_agent_roles"],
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
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ notes: "Alteração" }),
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
          method: "PATCH",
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
          'Verifique se seu usuário possui a feature "update:item_agent_roles".',
        status_code: 403,
      });
    });
  });
});
