import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/entry_records/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access entry records", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/00000000-0000-0000-0000-000000000000`,
        {
          method: "GET",
          headers: {},
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:entry_records".',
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
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:entry_records".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Read the complete entry record", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/${entry.id}`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: entry.id,
        created_at: entry.created_at.toISOString(),
        updated_at: entry.updated_at.toISOString(),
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
        status: "draft",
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
    });

    test("Reject an unknown entry", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:entry_records"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/00000000-0000-0000-0000-000000000000`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Entrada não encontrada.",
        action: "Verifique se o identificador da entrada está correto.",
        status_code: 404,
      });
    });

    test("Reject an invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:entry_records"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records/invalid`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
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
