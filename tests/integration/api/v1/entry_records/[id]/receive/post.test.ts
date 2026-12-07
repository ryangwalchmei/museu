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

describe("POST /api/v1/entry_records/[id]/receive", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access entry records", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/00000000-0000-0000-0000-000000000000/receive`,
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
          'Verifique se seu usuário possui a feature "receive:entry_records".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access entry records", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/00000000-0000-0000-0000-000000000000/receive`,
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
          'Verifique se seu usuário possui a feature "receive:entry_records".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Confirm receipt using the authenticated receiver", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["receive:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/receive`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            received_at: "2026-01-01T12:00:00Z",
            received_by: entry.id,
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
        received_at: "2026-01-01T12:00:00.000Z",
        entry_reason: "donation_offer",
        depositor_agent_id: null,
        owner_agent_id: null,
        received_by: user.id,
        expected_return_date: null,
        terms: null,
        receipt_document_id: null,
        status: "open",
        closed_at: null,
        notes: null,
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
      expect(events[0].actor_user_id).toBe(user.id);
      expect(events[0].before_data?.status).toBe("draft");
      expect(events[0].after_data?.status).toBe("open");
    });

    test("Reject missing receipt time", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["receive:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/receive`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo received_at é inválido.",
        action: "Informe data e hora válidas com fuso horário.",
        status_code: 400,
      });
    });

    test("Reject an impossible receipt date", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["receive:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/receive`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ received_at: "2026-02-30T12:00:00Z" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo received_at é inválido.",
        action: "Informe data e hora válidas com fuso horário.",
        status_code: 400,
      });
    });

    test("Reject a future receipt", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["receive:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/receive`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ received_at: "9999-01-01T12:00:00Z" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo received_at é inválido.",
        action: "O recebimento não pode estar no futuro.",
        status_code: 400,
      });
    });

    test("Reject a return date before receipt", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["receive:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord({
        expected_return_date: "2026-01-01",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/receive`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ received_at: "2026-01-02T12:00:00Z" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo expected_return_date é inválido.",
        action: "A devolução prevista não pode ser anterior ao recebimento.",
        status_code: 400,
      });
    });

    test("Reject repeated receipt", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["receive:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      await entryRecord.receive(entry.id, "2026-01-01T12:00:00Z", {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/receive`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ received_at: "2026-01-01T12:00:00Z" }),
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
    test("read permission does not grant receive access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/receive`,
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
          'Verifique se seu usuário possui a feature "receive:entry_records".',
        status_code: 403,
      });
    });

    test("update permission does not grant receive access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/receive`,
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
          'Verifique se seu usuário possui a feature "receive:entry_records".',
        status_code: 403,
      });
    });
  });
});
