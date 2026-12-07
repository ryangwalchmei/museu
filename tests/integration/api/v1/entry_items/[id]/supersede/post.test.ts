import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";
import entryItem from "models/core/entry-item";
import auditEvent from "models/audit-event";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/entry_items/[id]/supersede", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access entry items", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_items/00000000-0000-0000-0000-000000000000/supersede`,
        { method: "POST" },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "supersede:entry_items".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access entry items", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_items/00000000-0000-0000-0000-000000000000/supersede`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "supersede:entry_items".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Read permission does not grant supersede access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:entry_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_items/00000000-0000-0000-0000-000000000000/supersede`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "supersede:entry_items".',
        status_code: 403,
      });
    });
    test("Replace a link atomically while retaining the original", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["supersede:entry_items"],
      });
      const link = await orchestrator.createEntryItem({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_items/${link.id}/supersede`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            entry_id: link.entry_id,
            item_id: link.item_id,
            reason: "Corrigir descrição",
            condition_on_arrival: "Descrição corrigida",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        entry_id: link.entry_id,
        item_id: link.item_id,
        condition_on_arrival: "Descrição corrigida",
        completeness_notes: link.completeness_notes,
        outcome: link.outcome,
        resolved_at: link.resolved_at?.toISOString() ?? null,
        resolution_document_id: link.resolution_document_id,
        notes: link.notes,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        created_by: link.created_by,
        updated_by: link.updated_by,
        voided_at: link.voided_at?.toISOString() ?? null,
        voided_by: link.voided_by,
        void_reason: link.void_reason,
        supersedes_id: link.id,
      });
      const events = await auditEvent.listAll({
        request_id: response.headers.get("x-request-id")!,
      });
      expect(events).toHaveLength(2);
      expect(events.every((event) => event.actor_user_id === user.id)).toBe(
        true,
      );
      expect((await entryItem.findOneById(link.id)).void_reason).toBe(
        "Corrigir descrição",
      );
    });
    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["supersede:entry_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_items/invalid/supersede`,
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
