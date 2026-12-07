import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";
import auditEvent from "models/audit-event";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/acquisitions", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access acquisitions", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:acquisitions".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access acquisitions", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:acquisitions".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Create a draft with automatic number and server-owned authorship", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          method: "donation",
          status: "approved",
          acquisition_number: "FORGED",
          created_by: "00000000-0000-0000-0000-000000000000",
          approved_at: "2026-01-01",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        source_agent_id: null,
        acquisition_date: null,
        date_description: null,
        title_document_id: null,
        approved_by: null,
        approved_at: null,
        total_amount: null,
        currency: null,
        restrictions: null,
        notes: null,
        voided_at: null,
        voided_by: null,
        void_reason: null,
        supersedes_id: null,
        cancelled_at: null,
        cancelled_by: null,
        cancellation_reason: null,
        id: expect.any(String),
        acquisition_number: expect.stringMatching(/^AQ-[0-9]{6,}$/),
        method: "donation",
        status: "draft",
        created_by: user.id,
        updated_by: user.id,
        created_at: expect.any(String),
        updated_at: expect.any(String),
      });
      const events = await auditEvent.listAll({
        request_id: response.headers.get("x-request-id")!,
      });
      expect(events).toHaveLength(1);
      expect(events[0].actor_user_id).toBe(user.id);
      expect(events[0].entity_id).toBe(responseBody.id);
      expect(events[0].action).toBe("create");
    });
    test("Preserve exact monetary precision, date and linked records", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisitions"],
      });
      const agent = await orchestrator.createAnAgent();
      const document = await orchestrator.createDocument();
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          method: "purchase",
          source_agent_id: agent.id,
          title_document_id: document.id,
          acquisition_date: "2026-12-06",
          total_amount: "9999999999999999.99",
          currency: "BRL",
          notes: " Interno ",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        source_agent_id: agent.id,
        acquisition_date: "2026-12-06",
        date_description: null,
        title_document_id: document.id,
        approved_by: null,
        approved_at: null,
        total_amount: "9999999999999999.99",
        currency: "BRL",
        restrictions: null,
        notes: "Interno",
        voided_at: null,
        voided_by: null,
        void_reason: null,
        supersedes_id: null,
        cancelled_at: null,
        cancelled_by: null,
        cancellation_reason: null,
        id: expect.any(String),
        acquisition_number: expect.stringMatching(/^AQ-[0-9]{6,}$/),
        method: "purchase",
        status: "draft",
        created_by: user.id,
        updated_by: user.id,
        created_at: expect.any(String),
        updated_at: expect.any(String),
      });
    });
    test("Reject missing method", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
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
        message: "O campo method é inválido.",
        action: "Informe uma forma de aquisição válida.",
        status_code: 400,
      });
    });
    test("Reject invalid method", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ method: "loan" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo method é inválido.",
        action: "Informe uma forma de aquisição válida.",
        status_code: 400,
      });
    });
    test("Reject impossible dates", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          method: "donation",
          acquisition_date: "2026-02-30",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo acquisition_date é inválido.",
        action: "Informe uma data válida no formato AAAA-MM-DD.",
        status_code: 400,
      });
    });
    test("Reject negative amount", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          method: "purchase",
          total_amount: "-1",
          currency: "BRL",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo total_amount é inválido.",
        action:
          "Informe um valor decimal não negativo como texto, com até 16 dígitos inteiros e 2 casas decimais.",
        status_code: 400,
      });
    });
    test("Reject numeric amounts to avoid precision loss", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          method: "purchase",
          total_amount: 10,
          currency: "BRL",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo total_amount é inválido.",
        action:
          "Informe um valor decimal não negativo como texto, com até 16 dígitos inteiros e 2 casas decimais.",
        status_code: 400,
      });
    });
    test("Reject amount without currency", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ method: "purchase", total_amount: "0.00" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo currency é inválido.",
        action: "Informe a moeda quando houver valor monetário.",
        status_code: 400,
      });
    });
    test("Reject invalid currency", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ method: "purchase", currency: "brl" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo currency é inválido.",
        action: "Informe uma moeda com três letras maiúsculas, como BRL.",
        status_code: 400,
      });
    });
    test("Reject unknown document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          method: "donation",
          title_document_id: "00000000-0000-0000-0000-000000000000",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo title_document_id é inválido.",
        action: "Selecione um documento existente e não excluído.",
        status_code: 400,
      });
    });
    test("Reject inactive source agent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisitions"],
      });
      const agent = await orchestrator.createAnAgent({ is_active: false });
      const response = await fetch(`${webserver.origin}/api/v1/acquisitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ method: "donation", source_agent_id: agent.id }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo source_agent_id é inválido.",
        action: "Selecione um agente ativo e não excluído.",
        status_code: 400,
      });
    });
  });
});
