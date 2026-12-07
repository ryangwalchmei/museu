import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";
import entryRecord from "models/core/entry-record";
import entryItem from "models/core/entry-item";
import auditEvent from "models/audit-event";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/entry_records/[id]/close", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access entry records", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/00000000-0000-0000-0000-000000000000/close`,
        {
          method: "POST",
          headers: {},
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "close:entry_records".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access entry records", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/00000000-0000-0000-0000-000000000000/close`,
        {
          method: "POST",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "close:entry_records".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Close a received entry after all items are resolved", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["close:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const context = { actor_type: "user" as const, actor_user_id: user.id };
      await entryRecord.receive(entry.id, "2026-01-01T12:00:00Z", context);
      const link = await orchestrator.createEntryItem(
        { entry_id: entry.id },
        user.id,
      );
      await entryItem.resolve(
        link.id,
        { outcome: "returned", resolved_at: "2026-01-02T12:00:00Z" },
        context,
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/close`,
        {
          method: "POST",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: entry.id,
        title: "Entrada de teste",
        entry_number: entry.entry_number,
        created_at: entry.created_at.toISOString(),
        updated_at: expect.any(String),
        received_at: "2026-01-01T12:00:00.000Z",
        received_by: user.id,
        entry_reason: "donation_offer",
        depositor_agent_id: null,
        owner_agent_id: null,
        expected_return_date: null,
        terms: null,
        receipt_document_id: null,
        notes: null,
        status: "closed",
        closed_at: expect.any(String),
        voided_at: null,
        voided_by: null,
        void_reason: null,
        supersedes_id: null,
        cancelled_at: null,
        cancelled_by: null,
        cancellation_reason: null,
      });
      const events = await auditEvent.listAll({
        request_id: response.headers.get("x-request-id")!,
      });
      expect(events).toHaveLength(1);
      expect(events[0].action).toBe("close");
      expect(events[0].actor_user_id).toBe(user.id);
    });

    test("Reject closing an entry with pending items", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["close:entry_records"],
      });
      const link = await orchestrator.createEntryItem({}, user.id);
      await entryRecord.receive(link.entry_id, "2026-01-01T12:00:00Z", {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${link.entry_id}/close`,
        {
          method: "POST",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo entry_items é inválido.",
        action:
          "Vincule os itens e resolva todos os vínculos válidos antes de encerrar a entrada.",
        status_code: 400,
      });
    });

    test("Read permission does not grant closure", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/close`,
        {
          method: "POST",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "close:entry_records".',
        status_code: 403,
      });
    });
  });
});
