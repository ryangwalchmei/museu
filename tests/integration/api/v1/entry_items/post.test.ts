import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";
import auditEvent from "models/audit-event";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/entry_items", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access entry items", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/entry_items`, {
        method: "POST",
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:entry_items".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access entry items", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/entry_items`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:entry_items".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Read permission does not grant create access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:entry_items"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/entry_items`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:entry_items".',
        status_code: 403,
      });
    });
    test("Create a pending link with server-controlled authorship", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:entry_items"],
      });
      const entry = await orchestrator.createEntryRecord();
      const item = await orchestrator.createCollectionItem();
      const response = await fetch(`${webserver.origin}/api/v1/entry_items`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          entry_id: entry.id,
          item_id: item.id,
          outcome: "returned",
          created_by: "forged",
          notes: " Chegada ",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        entry_id: entry.id,
        item_id: item.id,
        condition_on_arrival: null,
        completeness_notes: null,
        notes: "Chegada",
        outcome: "pending",
        resolved_at: null,
        resolution_document_id: null,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        created_by: user.id,
        updated_by: user.id,
        voided_at: null,
        voided_by: null,
        void_reason: null,
        supersedes_id: null,
      });
      const events = await auditEvent.listAll({
        request_id: response.headers.get("x-request-id")!,
      });
      expect(events).toHaveLength(1);
      expect(events.every((event) => event.actor_user_id === user.id)).toBe(
        true,
      );
    });
  });
});
