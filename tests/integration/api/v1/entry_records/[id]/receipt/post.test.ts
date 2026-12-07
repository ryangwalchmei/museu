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

describe("POST /api/v1/entry_records/[id]/receipt", () => {
  describe("Anonymous user", () => {
    test("Should not be able to attach a receipt", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/00000000-0000-0000-0000-000000000000/receipt`,
        { method: "POST" },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:entry_records".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to attach a receipt", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/00000000-0000-0000-0000-000000000000/receipt`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:entry_records".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Attach a pending receipt after reception without changing other fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:entry_records"],
      });
      const draft = await orchestrator.createEntryRecord({
        notes: "Preservar",
      });
      const entry = await entryRecord.receive(
        draft.id,
        "2026-01-01T12:00:00Z",
        { actor_type: "user", actor_user_id: user.id },
      );
      const document = await orchestrator.createDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/receipt`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            receipt_document_id: document.id,
            status: "draft",
            notes: "Não aceitar",
          }),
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
        notes: "Preservar",
        receipt_document_id: document.id,
        status: "open",
        closed_at: null,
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
      expect(events[0].before_data?.receipt_document_id).toBe(null);
      expect(events[0].after_data?.receipt_document_id).toBe(document.id);
    });

    test("Reject replacing an existing receipt", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:entry_records"],
      });
      const original = await orchestrator.createDocument();
      const replacement = await orchestrator.createDocument();
      const entry = await orchestrator.createEntryRecord({
        receipt_document_id: original.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/receipt`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ receipt_document_id: replacement.id }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Esta entrada já possui um comprovante.",
        action: "Atualize a consulta para visualizar o documento vinculado.",
        status_code: 400,
      });
      expect(
        (await entryRecord.findOneById(entry.id)).receipt_document_id,
      ).toBe(original.id);
    });

    test("Reject attaching to a cancelled entry", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      await entryRecord.cancel(entry.id, "Duplicidade", {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const document = await orchestrator.createDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/receipt`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ receipt_document_id: document.id }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Esta entrada não pode receber um comprovante.",
        action:
          "Selecione uma entrada em rascunho ou aberta, que não esteja invalidada.",
        status_code: 400,
      });
    });

    test("Reject an unknown document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}/receipt`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            receipt_document_id: "00000000-0000-0000-0000-000000000000",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo receipt_document_id é inválido.",
        action: "Selecione um documento existente e não excluído.",
        status_code: 400,
      });
    });
  });
});
