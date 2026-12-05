import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/audit_events", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access audit events", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/audit_events`, {
        method: "GET",
        headers: {},
      });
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
      const response = await fetch(`${webserver.origin}/api/v1/audit_events`, {
        method: "GET",
        headers: { Cookie: `session_id=${session.token}` },
      });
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
      const event = await orchestrator.createAuditEvent();
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events?entity_id=${event.entity_id}`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([
        {
          id: event.id,
          occurred_at: event.occurred_at.toISOString(),
          actor_user_id: null,
          actor_username: null,
          actor_type: "system",
          action: "create",
          entity_type: "collection_items",
          entity_id: event.entity_id,
          before_data: null,
          after_data: { title: "Item de auditoria" },
          reason: null,
          request_id: null,
        },
      ]);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });

    test("Collection read permission does not grant audit access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/audit_events`, {
        method: "GET",
        headers: { Cookie: `session_id=${session.token}` },
      });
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

    test("Filter by actor, action, entity and request", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const { user } = await orchestrator.createAuthenticatedUser();
      const requestId = randomUUID();
      const event = await orchestrator.createAuditEvent(
        {},
        { actor_type: "user", actor_user_id: user.id, request_id: requestId },
      );
      await orchestrator.createAuditEvent();
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events?actor_user_id=${user.id}&action=create&entity_type=collection_items&request_id=${requestId}`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([
        {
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
          request_id: requestId,
        },
      ]);
    });

    test("Paginate with stable ordering", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const entityId = randomUUID();
      await orchestrator.createAuditEvent({ entity_id: entityId });
      await orchestrator.createAuditEvent({ entity_id: entityId });
      const first = await fetch(
        `${webserver.origin}/api/v1/audit_events?entity_id=${entityId}&limit=1&offset=0`,
        { headers: { Cookie: `session_id=${session.token}` } },
      );
      const firstBody = await first.json();
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events?entity_id=${entityId}&limit=1&offset=1`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(first.status).toBe(200);
      expect(response.status).toBe(200);
      expect(firstBody).toHaveLength(1);
      expect(responseBody).toHaveLength(1);
      expect(firstBody[0].id).not.toBe(responseBody[0].id);
    });

    test("Reject excessive page size", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events?limit=101`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O filtro limit é inválido.",
        action: "Informe um inteiro entre 1 e 100.",
        status_code: 400,
      });
    });

    test("Reject negative offset", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events?offset=-1`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O filtro offset é inválido.",
        action: "Informe um inteiro entre 0 e 2147483647.",
        status_code: 400,
      });
    });

    test("Reject invalid entity ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events?entity_id=invalid`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo entity_id é inválido.",
        action: "Informe um UUID válido para entity_id.",
        status_code: 400,
      });
    });

    test("Reject repeated filters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events?action=create&action=update`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O filtro action é inválido.",
        action: "Informe um texto não vazio para o filtro.",
        status_code: 400,
      });
    });

    test("Reject POST on audit events", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/audit_events`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
      });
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
