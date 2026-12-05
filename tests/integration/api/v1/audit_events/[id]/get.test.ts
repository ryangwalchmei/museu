import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/audit_events/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access audit events", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events/00000000-0000-0000-0000-000000000000`,
        { method: "GET", headers: {} },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:audit_events".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access audit events", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events/00000000-0000-0000-0000-000000000000`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:audit_events".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Read the complete audit event", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const { user } = await orchestrator.createAuthenticatedUser();
      const event = await orchestrator.createAuditEvent(
        {},
        { actor_type: "user", actor_user_id: user.id },
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events/${event.id}`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: event.id,
        occurred_at: event.occurred_at.toISOString(),
        actor_user_id: user.id,
        actor_username: user.username,
        actor_type: "user",
        action: "create",
        entity_type: "collection_items",
        entity_id: event.entity_id,
        before_data: null,
        after_data: { title: "Item de auditoria" },
        reason: null,
        request_id: null,
      });
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });

    test("Collection read permission does not grant audit access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events/00000000-0000-0000-0000-000000000000`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:audit_events".',
        status_code: 403,
      });
    });

    test("Reject unknown event", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events/${randomUUID()}`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Evento de auditoria não encontrado.",
        action: "Verifique se o identificador do evento está correto.",
        status_code: 404,
      });
    });

    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events/invalid`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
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

    test("Reject PATCH on audit events", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events/00000000-0000-0000-0000-000000000000`,
        { method: "PATCH", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(405);
      expect(responseBody).toEqual({
        name: "MethodNotAllowedError",
        message: "Método não permitido para este endpoint.",
        action:
          "Verifique se o método HTTP enviado é válido para este endpoint.",
        status_code: 405,
      });
    });

    test("Reject DELETE on audit events", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events/00000000-0000-0000-0000-000000000000`,
        {
          method: "DELETE",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(405);
      expect(responseBody).toEqual({
        name: "MethodNotAllowedError",
        message: "Método não permitido para este endpoint.",
        action:
          "Verifique se o método HTTP enviado é válido para este endpoint.",
        status_code: 405,
      });
    });
  });
});
