import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import userModel from "models/user";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("PATCH /api/v1/users/[username]/role", () => {
  describe("Anonymous user", () => {
    test("Cannot assign roles", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/users/example/role`,
        { method: "PATCH" },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "assign:roles".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Cannot assign roles", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/users/example/role`,
        { method: "PATCH", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "assign:roles".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Assigns a role with individual exclusions and audits the exact change", async () => {
      const { session, user: actor } =
        await orchestrator.createAuthenticatedUser({
          features: ["assign:roles", "read:documents"],
        });
      const { user: target } = await orchestrator.createAuthenticatedUser();
      const assignedRole = await orchestrator.createRole({
        features: ["read:documents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.username}/role`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            role_id: assignedRole.id.toUpperCase(),
            excluded_features: ["read:documents"],
            reason: "Consulta suspensa",
            features: ["dev"],
            banned_at: null,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: target.id,
        username: target.username,
        role_id: assignedRole.id,
        excluded_features: ["read:documents"],
        additional_features: [],
        features: [],
        updated_at: expect.any(String),
      });
      const events = await database.query({
        text: "SELECT * FROM audit_events WHERE entity_id = $1 AND actor_user_id = $2;",
        values: [target.id, actor.id],
      });
      expect(events.rows).toEqual([
        {
          id: expect.any(String),
          occurred_at: expect.any(Date),
          actor_user_id: actor.id,
          actor_type: "user",
          action: "update",
          entity_type: "users",
          entity_id: target.id,
          before_data: {
            id: target.id,
            username: target.username,
            role_id: target.role_id,
            excluded_features: [],
            additional_features: [],
            features: target.features,
            banned_at: null,
            banned_by: null,
          },
          after_data: {
            id: target.id,
            username: target.username,
            role_id: assignedRole.id,
            excluded_features: ["read:documents"],
            additional_features: [],
            features: [],
            banned_at: null,
            banned_by: null,
          },
          reason: "Consulta suspensa",
          request_id: response.headers.get("x-request-id"),
        },
      ]);
    });

    test("Removing and restoring a feature changes the same existing session", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["assign:roles", "read:roles"],
      });
      const { session: targetSession, user: target } =
        await orchestrator.createAuthenticatedUser();
      const assignedRole = await orchestrator.createRole({
        features: ["read:roles"],
      });
      const assignment = await fetch(
        `${webserver.origin}/api/v1/users/${target.username}/role`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            role_id: assignedRole.id,
            reason: "Consulta",
          }),
        },
      );
      const assignmentBody = await assignment.json();
      expect(assignment.status).toBe(200);
      expect(assignmentBody.features).toEqual(["read:roles"]);
      const allowed = await fetch(`${webserver.origin}/api/v1/roles`, {
        headers: { Cookie: `session_id=${targetSession.token}` },
      });
      const allowedBody = await allowed.json();
      expect(allowed.status).toBe(200);
      expect(allowedBody.map((entry: { id: string }) => entry.id)).toContain(
        assignedRole.id,
      );
      const exclusion = await fetch(
        `${webserver.origin}/api/v1/users/${target.username}/role`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            excluded_features: ["read:roles"],
            reason: "Retirar consulta",
          }),
        },
      );
      const exclusionBody = await exclusion.json();
      expect(exclusion.status).toBe(200);
      expect(exclusionBody.features).toEqual([]);
      const denied = await fetch(`${webserver.origin}/api/v1/roles`, {
        headers: { Cookie: `session_id=${targetSession.token}` },
      });
      const deniedBody = await denied.json();
      expect(denied.status).toBe(403);
      expect(deniedBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:roles".',
        status_code: 403,
      });
      const restored = await fetch(
        `${webserver.origin}/api/v1/users/${target.username}/role`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            excluded_features: [],
            reason: "Restaurar consulta",
          }),
        },
      );
      const restoredBody = await restored.json();
      expect(restored.status).toBe(200);
      expect(restoredBody.features).toEqual(["read:roles"]);
      const allowedAgain = await fetch(`${webserver.origin}/api/v1/roles`, {
        headers: { Cookie: `session_id=${targetSession.token}` },
      });
      const allowedAgainBody = await allowedAgain.json();
      expect(allowedAgain.status).toBe(200);
      expect(allowedAgainBody).toEqual(allowedBody);
    });

    test("Requires a justification without changing the account", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["assign:roles"],
      });
      const { user: target } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.username}/role`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ excluded_features: [] }),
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
      expect(await userModel.findOneById(target.id)).toEqual(target);
    });

    test("Cannot delegate a feature the actor does not have even when excluded", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["assign:roles"],
      });
      const { user: target } = await orchestrator.createAuthenticatedUser();
      const assignedRole = await orchestrator.createRole({
        features: ["read:documents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.username}/role`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            role_id: assignedRole.id,
            excluded_features: ["read:documents"],
            reason: "Tentativa",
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

    test("Cannot exclude system control features", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["assign:roles"],
      });
      const { user: target } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.username}/role`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            excluded_features: ["banned"],
            reason: "Tentativa",
          }),
        },
      );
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

    test("Cannot activate a pending account by assigning a role", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["assign:roles"],
      });
      const target = await orchestrator.createUser();
      const assignedRole = await orchestrator.createRole();
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.username}/role`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            role_id: assignedRole.id,
            reason: "Tentativa",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Esta conta ainda não está ativa.",
        action: "Ative a conta antes de atribuir um papel.",
        status_code: 400,
      });
    });
  });
});
