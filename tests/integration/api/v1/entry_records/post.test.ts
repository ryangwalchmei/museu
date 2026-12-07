import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";
import auditEvent from "models/audit-event";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/entry_records", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access entry records", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/entry_records`, {
        method: "POST",
        headers: {},
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:entry_records".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access entry records", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/entry_records`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:entry_records".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Create a draft with an automatic number and ignore forged workflow fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:entry_records"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/entry_records`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Entrada de teste",
          entry_reason: "donation_offer",
          entry_number: "FORGED",
          status: "open",
          received_by: user.id,
          received_at: "2026-01-01T12:00:00Z",
          supersedes_id: user.id,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        created_at: expect.any(String),
        updated_at: expect.any(String),
        entry_number: "EN-000001",
        received_at: null,
        title: "Entrada de teste",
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
      const events = await auditEvent.listAll({
        request_id: response.headers.get("x-request-id")!,
      });
      expect(events).toHaveLength(1);
      expect(events[0].actor_user_id).toBe(user.id);
      expect(events[0].action).toBe("create");
      expect(events[0].entity_id).toBe(responseBody.id);
    });

    test("Create with agents, document and a date-only expected return", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:entry_records"],
      });
      const agent = await orchestrator.createAnAgent();
      const document = await orchestrator.createDocument();
      const response = await fetch(`${webserver.origin}/api/v1/entry_records`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Entrada de teste",
          entry_reason: "loan",
          depositor_agent_id: agent.id,
          owner_agent_id: agent.id,
          receipt_document_id: document.id,
          expected_return_date: "2026-12-31",
          terms: " Termos ",
          notes: " Interno ",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        created_at: expect.any(String),
        updated_at: expect.any(String),
        entry_number: "EN-000002",
        received_at: null,
        title: "Entrada de teste",
        entry_reason: "loan",
        depositor_agent_id: agent.id,
        owner_agent_id: agent.id,
        received_by: null,
        expected_return_date: "2026-12-31",
        terms: "Termos",
        receipt_document_id: document.id,
        status: "draft",
        closed_at: null,
        notes: "Interno",
        voided_at: null,
        voided_by: null,
        void_reason: null,
        supersedes_id: null,
        cancelled_at: null,
        cancelled_by: null,
        cancellation_reason: null,
      });
    });

    test("Reject missing entry reason", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:entry_records"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/entry_records`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ notes: "Rascunho" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo entry_reason é inválido.",
        action: "Informe um motivo de entrada válido.",
        status_code: 400,
      });
    });

    test("Reject unknown entry reason", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:entry_records"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/entry_records`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Entrada de teste",
          entry_reason: "unknown",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo entry_reason é inválido.",
        action: "Informe um motivo de entrada válido.",
        status_code: 400,
      });
    });

    test("Reject impossible expected return date", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:entry_records"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/entry_records`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Entrada de teste",
          entry_reason: "loan",
          expected_return_date: "2026-02-30",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo expected_return_date é inválido.",
        action: "Informe uma data válida no formato AAAA-MM-DD.",
        status_code: 400,
      });
    });

    test("Reject an inactive depositor", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:entry_records"],
      });
      const agent = await orchestrator.createAnAgent({ is_active: false });
      const response = await fetch(`${webserver.origin}/api/v1/entry_records`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Entrada de teste",
          entry_reason: "loan",
          depositor_agent_id: agent.id,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo depositor_agent_id é inválido.",
        action: "Selecione um agente ativo e não excluído.",
        status_code: 400,
      });
    });

    test("Reject an unknown receipt document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:entry_records"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/entry_records`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Entrada de teste",
          entry_reason: "loan",
          receipt_document_id: "00000000-0000-0000-0000-000000000000",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo receipt_document_id é inválido.",
        action: "Selecione um documento existente e não excluído.",
        status_code: 400,
      });
    });
    test("Reject a new entry without a title", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:entry_records"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/entry_records`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ entry_reason: "other" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo title é inválido.",
        action: "Informe um título de até 200 caracteres.",
        status_code: 400,
      });
    });
  });
});
