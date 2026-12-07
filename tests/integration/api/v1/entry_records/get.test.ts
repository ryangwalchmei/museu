import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/entry_records", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access entry records", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/entry_records`, {
        method: "GET",
        headers: {},
      });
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
      const response = await fetch(`${webserver.origin}/api/v1/entry_records`, {
        method: "GET",
        headers: { Cookie: `session_id=${session.token}` },
      });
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
    test("Read and filter drafts with read permission alone", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:entry_records"],
      });
      const entry = await orchestrator.createEntryRecord();
      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records?search=${entry.entry_number}&status=draft&entry_reason=donation_offer&limit=1&offset=0`,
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
      expect(responseBody).toEqual([
        {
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
        },
      ]);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });

    test("Reject repeated status", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:entry_records"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records?status=draft&status=open`,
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
        message: "O campo status é inválido.",
        action: "Informe draft, open, closed ou cancelled.",
        status_code: 400,
      });
    });

    test("Reject excessive page size", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:entry_records"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/entry_records?limit=101`,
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
        message: "O campo limit é inválido.",
        action: "Informe um inteiro entre 1 e 100.",
        status_code: 400,
      });
    });
  });
});
