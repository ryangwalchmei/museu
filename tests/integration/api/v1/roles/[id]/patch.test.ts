import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("PATCH /api/v1/roles/[id]", () => {
  describe("Anonymous user", () => {
    test("Cannot access this role operation", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/00000000-0000-4000-8000-000000000000`,
        { method: "PATCH" },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:roles".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Cannot access this role operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/00000000-0000-4000-8000-000000000000`,
        { method: "PATCH", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:roles".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Updates allowed permissions and records before and after values", async () => {
      const created = await orchestrator.createRole();
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["update:roles", "read:documents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            name: "Revisor",
            description: "Consulta interna",
            features: ["read:documents"],
            is_system: true,
            code: "developer",
            reason: "Revisão de acesso",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: created.id,
        code: null,
        name: "Revisor",
        description: "Consulta interna",
        features: ["read:documents"],
        is_system: false,
        created_at: created.created_at.toISOString(),
        updated_at: expect.any(String),
      });
      const events = await database.query({
        text: "SELECT * FROM audit_events WHERE entity_type='roles' AND entity_id=$1 AND action='update'",
        values: [created.id],
      });
      expect(events.rows).toHaveLength(1);
      expect(events.rows[0]).toEqual({
        id: expect.any(String),
        occurred_at: expect.any(Date),
        actor_type: "user",
        actor_user_id: user.id,
        action: "update",
        entity_type: "roles",
        entity_id: created.id,
        before_data: JSON.parse(JSON.stringify(created)),
        after_data: responseBody,
        reason: "Revisão de acesso",
        request_id: response.headers.get("x-request-id"),
      });
    });

    test("Read permission does not grant edit access", async () => {
      const created = await orchestrator.createRole();
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: "Editado", reason: "Teste" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:roles".',
        status_code: 403,
      });
    });

    test("Cannot edit a system role without developer permission", async () => {
      const stored = await database.query(
        "SELECT id FROM roles WHERE code='standard'",
      );
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/${stored.rows[0].id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: "Novo padrão", reason: "Teste" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Somente desenvolvedores podem editar papéis do sistema.",
        action: "Solicite a alteração a um desenvolvedor autorizado.",
        status_code: 403,
      });
    });

    test("Cannot take over a more privileged role by removing its permissions", async () => {
      const created = await orchestrator.createRole({
        features: ["delete:documents"],
      });
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ features: [], reason: "Teste" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não pode gerenciar permissões que não possui.",
        action: "Utilize apenas features incluídas nas suas permissões atuais.",
        status_code: 403,
      });
    });

    test("Cannot add a permission the editor does not possess", async () => {
      const created = await orchestrator.createRole();
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            features: ["delete:documents"],
            reason: "Teste",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não pode gerenciar permissões que não possui.",
        action: "Utilize apenas features incluídas nas suas permissões atuais.",
        status_code: 403,
      });
    });

    test("Clears optional descriptions and features without changing identity", async () => {
      const created = await orchestrator.createRole({
        description: "Descrição",
        features: ["read:documents"],
      });
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:roles", "read:documents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            description: null,
            features: [],
            reason: "Redução de acesso",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: created.id,
        code: null,
        name: created.name,
        description: null,
        features: [],
        is_system: false,
        created_at: created.created_at.toISOString(),
        updated_at: expect.any(String),
      });
    });

    test("Rejects changes without a reason", async () => {
      const created = await orchestrator.createRole();
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: "Novo nome" }),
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
    });

    test("Rejects a missing role", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/00000000-0000-4000-8000-000000000000`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: "Novo", reason: "Teste" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Papel não encontrado.",
        action: "Verifique se o identificador do papel está correto.",
        status_code: 404,
      });
    });
  });
});
