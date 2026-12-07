import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/entry_items", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access entry items", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/entry_items`, {
        method: "GET",
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:entry_items".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access entry items", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/entry_items`, {
        method: "GET",
        headers: { Cookie: `session_id=${session.token}` },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:entry_items".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Read entry items", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:entry_items"],
      });
      const link = await orchestrator.createEntryItem({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_items?entry_id=${link.entry_id}`,
        { headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([
        {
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
          updated_at: link.updated_at.toISOString(),
          created_by: link.created_by,
          updated_by: link.updated_by,
          voided_at: link.voided_at?.toISOString() ?? null,
          voided_by: link.voided_by,
          void_reason: link.void_reason,
          supersedes_id: link.supersedes_id,
        },
      ]);
    });
  });
});
