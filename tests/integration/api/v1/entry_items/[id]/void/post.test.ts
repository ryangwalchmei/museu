import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";
import auditEvent from "models/audit-event";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/entry_items/[id]/void", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access entry items", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_items/00000000-0000-0000-0000-000000000000/void`,
        { method: "POST" },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "void:entry_items".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access entry items", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_items/00000000-0000-0000-0000-000000000000/void`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "void:entry_items".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Read permission does not grant void access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:entry_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_items/00000000-0000-0000-0000-000000000000/void`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "void:entry_items".',
        status_code: 403,
      });
    });
    test("Invalidate a link while retaining history", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["void:entry_items"],
      });
      const link = await orchestrator.createEntryItem({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_items/${link.id}/void`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Vínculo incorreto" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: link.id,
        entry_id: link.entry_id,
        item_id: link.item_id,
        condition_on_arrival: link.condition_on_arrival,
        completeness_notes: link.completeness_notes,
        outcome: link.outcome,
        resolved_at: link.resolved_at?.toISOString() ?? null,
        resolution_document_id: link.resolution_document_id,
        notes: link.notes,
        created_at: link.created_at.toISOString(),
        updated_at: expect.any(String),
        created_by: link.created_by,
        updated_by: link.updated_by,
        voided_at: expect.any(String),
        voided_by: user.id,
        void_reason: "Vínculo incorreto",
        supersedes_id: link.supersedes_id,
      });
      const events = await auditEvent.listAll({
        request_id: response.headers.get("x-request-id")!,
      });
      expect(events).toHaveLength(1);
      expect(events.every((event) => event.actor_user_id === user.id)).toBe(
        true,
      );
    });
    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["void:entry_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_items/invalid/void`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            notes: "x",
            entry_id: "00000000-0000-0000-0000-000000000000",
            item_id: "00000000-0000-0000-0000-000000000000",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });
  });
});
