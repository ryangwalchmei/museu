import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";
import entryRecord from "models/core/entry-record";
import auditEvent from "models/audit-event";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/entry_records/[id]/cancel", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access entry records", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/00000000-0000-0000-0000-000000000000/cancel`,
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
          'Verifique se seu usuário possui a feature "cancel:entry_records".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access entry records", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/00000000-0000-0000-0000-000000000000/cancel`,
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
          'Verifique se seu usuário possui a feature "cancel:entry_records".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Cancel a draft and retain its number, responsible user and justification", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            reason: " Entrada duplicada ",
            cancelled_by: entry.id,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: entry.id,
        created_at: entry.created_at.toISOString(),
        updated_at: expect.any(String),
        title: "Entrada de teste",
        entry_number: entry.entry_number,
        received_at: null,
        entry_reason: "donation_offer",
        depositor_agent_id: null,
        owner_agent_id: null,
        received_by: null,
        expected_return_date: null,
        terms: null,
        receipt_document_id: null,
        status: "cancelled",
        closed_at: null,
        notes: null,
        voided_at: null,
        voided_by: null,
        void_reason: null,
        supersedes_id: null,
        cancelled_at: expect.any(String),
        cancelled_by: user.id,
        cancellation_reason: "Entrada duplicada",
      });
      const events = await auditEvent.listAll({
        request_id: response.headers.get("x-request-id")!,
      });
      expect(events).toHaveLength(1);
      expect(events[0].actor_user_id).toBe(user.id);
      expect(events[0].reason).toBe("Entrada duplicada");
      expect(events[0].action).toBe("cancel");
    });

    test("Reject cancellation without justification", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: " " }),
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

    test("Reject cancellation after receipt", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      await entryRecord.receive(entry.id, "2026-01-01T12:00:00Z", {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Tentativa" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Esta entrada não está em rascunho.",
        action:
          "Entradas recebidas ou canceladas não podem ser alteradas ou canceladas por este fluxo.",
        status_code: 400,
      });
    });

    test("Reject repeated cancellation", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      await entryRecord.cancel(entry.id, "Duplicada", {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Tentativa" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Esta entrada não está em rascunho.",
        action:
          "Entradas recebidas ou canceladas não podem ser alteradas ou canceladas por este fluxo.",
        status_code: 400,
      });
    });
    test("read permission does not grant cancel access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            received_at: "2026-01-01T12:00:00Z",
            reason: "Teste",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "cancel:entry_records".',
        status_code: 403,
      });
    });

    test("update permission does not grant cancel access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            received_at: "2026-01-01T12:00:00Z",
            reason: "Teste",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "cancel:entry_records".',
        status_code: 403,
      });
    });
  });
});
