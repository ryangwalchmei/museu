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

describe("PATCH /api/v1/entry_records/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access entry records", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/00000000-0000-0000-0000-000000000000`,
        {
          method: "PATCH",
          headers: {},
        },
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
    test("Should not be able to access entry records", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/00000000-0000-0000-0000-000000000000`,
        {
          method: "PATCH",
          headers: { Cookie: `session_id=${session.token}` },
        },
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
    test("Edit a draft and clear optional fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord({
        terms: "Antes",
        expected_return_date: "2026-12-31",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            entry_reason: "identification",
            terms: null,
            expected_return_date: null,
            notes: " Ajustada ",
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
        entry_reason: "identification",
        depositor_agent_id: null,
        owner_agent_id: null,
        received_by: null,
        expected_return_date: null,
        terms: null,
        receipt_document_id: null,
        status: "draft",
        closed_at: null,
        notes: "Ajustada",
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
      expect(events[0].actor_user_id).toBe(user.id);
      expect(events[0].before_data?.entry_reason).toBe("donation_offer");
      expect(events[0].after_data?.entry_reason).toBe("identification");
      expect(events[0].after_data).not.toHaveProperty("notes");
    });

    test("Reject attempts to change workflow state through ordinary editing", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            status: "closed",
            closed_at: "2026-01-01T00:00:00Z",
            entry_number: "FORGED",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nenhum dado foi enviado para atualização.",
        action: "Informe ao menos um campo editável.",
        status_code: 400,
      });
    });

    test("Reject editing after receipt", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      await entryRecord.receive(entry.id, "2026-01-01T12:00:00Z", {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ notes: "Mudança" }),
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

    test("Read permission does not grant editing", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ notes: "Mudança" }),
        },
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
});
