import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/roles", () => {
  describe("Anonymous user", () => {
    test("Cannot access this role operation", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/roles`, {
        method: "POST",
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:roles".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Cannot access this role operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/roles`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:roles".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Creates a custom role without granting system flags and records its audit", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["create:roles"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/roles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "  Consulta limitada  ",
          description: "  Sem permissões  ",
          features: [],
          is_system: true,
          code: "developer",
          reason: "  Novo papel  ",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        code: null,
        name: "Consulta limitada",
        description: "Sem permissões",
        features: [],
        is_system: false,
        created_at: expect.any(String),
        updated_at: expect.any(String),
      });
      expect(response.headers.get("cache-control")).toBe(
        "private, no-store, max-age=0",
      );
      const events = await database.query({
        text: "SELECT * FROM audit_events WHERE entity_type='roles' AND entity_id=$1",
        values: [responseBody.id],
      });
      expect(events.rows).toHaveLength(1);
      expect(events.rows[0]).toEqual({
        id: expect.any(String),
        occurred_at: expect.any(Date),
        actor_user_id: user.id,
        actor_type: "user",
        action: "create",
        entity_type: "roles",
        entity_id: responseBody.id,
        before_data: null,
        after_data: responseBody,
        reason: "Novo papel",
        request_id: response.headers.get("x-request-id"),
      });
    });

    test("Creates a role with only permissions held by its creator", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:roles", "read:documents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/roles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Consulta de documentos",
          features: ["read:documents", "read:documents"],
          reason: "Consulta interna",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        code: null,
        name: "Consulta de documentos",
        description: null,
        features: ["read:documents"],
        is_system: false,
        created_at: expect.any(String),
        updated_at: expect.any(String),
      });
    });

    test("Rejects permissions the creator does not possess", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:roles"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/roles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Escalada",
          features: ["delete:documents"],
          reason: "Teste",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não pode gerenciar permissões que não possui.",
        action: "Utilize apenas features incluídas nas suas permissões atuais.",
        status_code: 403,
      });
    });

    test("Technical permission possession alone does not allow delegating it", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:roles", "create:migrations"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/roles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Técnico",
          features: ["create:migrations"],
          reason: "Teste",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Somente desenvolvedores podem gerenciar permissões técnicas.",
        action: "Solicite a alteração a um desenvolvedor autorizado.",
        status_code: 403,
      });
    });

    test("Rejects account states as role permissions", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:roles"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/roles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Estado",
          features: ["banned"],
          reason: "Teste",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Features de controle do sistema não podem integrar papéis.",
        action:
          "Remova as features de banimento, ativação ou controle interno da lista.",
        status_code: 400,
      });
    });

    test("Requires a reason", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:roles"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/roles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Sem motivo", features: [] }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Justificativa obrigatória.",
        action: "Informe o motivo da operação.",
        status_code: 400,
      });
    });

    test("Rejects an invalid name", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:roles"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/roles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "  ", features: [], reason: "Teste" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome do papel inválido.",
        action: "Informe um nome entre 1 e 100 caracteres.",
        status_code: 400,
      });
    });

    test("Rejects an unknown feature", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:roles"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/roles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Desconhecido",
          features: ["unknown:feature"],
          reason: "Teste",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Features inválidas: unknown:feature.",
        action: "Utilize apenas as features disponíveis no sistema.",
        status_code: 400,
      });
    });

    test("Rejects duplicate names regardless of case and surrounding whitespace", async () => {
      await orchestrator.createRole({ name: "Catalogador" });
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:roles"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/roles`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: " CATALOGADOR ",
          features: [],
          reason: "Teste",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(409);
      expect(responseBody).toEqual({
        name: "ConflictError",
        message: "Já existe um papel com este nome.",
        action: "Informe um nome diferente para o papel.",
        status_code: 409,
      });
    });
  });
});
