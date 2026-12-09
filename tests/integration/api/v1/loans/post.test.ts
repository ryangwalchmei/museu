import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import database from "infra/database";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/loans", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access loans", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:loans".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access loans", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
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
        action: 'Verifique se seu usuário possui a feature "create:loans".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Create a draft with automatic number and server-controlled fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{
            direction: "outgoing",
            counterparty_agent_id: agent.id,
            purpose: "Empréstimo para exposição",
          },
          purpose: " Empréstimo para exposição ",
          loan_number: "FORGED",
          status: "approved",
          approved_by: randomUUID(),
          created_by: randomUUID(),
          voided_at: new Date(),
          closed_at: new Date(),
          cancelled_by: randomUUID(),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        loan_number: expect.stringMatching(/^EM-\d{6,}$/),
        direction: "outgoing",
        counterparty_agent_id: agent.id,
        contact_agent_id: null,
        purpose: "Empréstimo para exposição",
        starts_on: null,
        due_on: null,
        agreement_document_id: null,
        insurance_document_id: null,
        exhibition_id: null,
        terms: null,
        notes: null,
        status: "draft",
        closed_at: null,
        approved_at: null,
        approved_by: null,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        created_by: user.id,
        updated_by: user.id,
        voided_at: null,
        voided_by: null,
        void_reason: null,
        supersedes_id: null,
        cancelled_at: null,
        cancelled_by: null,
        cancellation_reason: null,
      });
      const audit = await database.query({
        text: "SELECT action,actor_user_id,after_data FROM audit_events WHERE entity_id=$1",
        values: [responseBody.id],
      });
      expect(audit.rows).toEqual([
        { action: "create", actor_user_id: user.id, after_data: responseBody },
      ]);
    });

    test("Create an incoming loan with contacts, documents, dates and exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const contact = await orchestrator.createAnAgent();
      const agreement = await orchestrator.createDocument();
      const insurance = await orchestrator.createDocument();
      const exhibition = await orchestrator.createExhibition();
      const input = {
        direction: "incoming",
        counterparty_agent_id: agent.id,
        contact_agent_id: contact.id,
        purpose: "Estudo botânico",
        starts_on: "2027-01-10",
        due_on: "2027-03-10",
        agreement_document_id: agreement.id,
        insurance_document_id: insurance.id,
        exhibition_id: exhibition.id,
        terms: " Sem exposição ao sol ",
        notes: " Transporte especializado ",
      };
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(input),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        ...{
          id: expect.any(String),
          loan_number: expect.stringMatching(/^EM-\d{6,}$/),
          direction: "outgoing",
          counterparty_agent_id: agent.id,
          contact_agent_id: null,
          purpose: "Empréstimo para exposição",
          starts_on: null,
          due_on: null,
          agreement_document_id: null,
          insurance_document_id: null,
          exhibition_id: null,
          terms: null,
          notes: null,
          status: "draft",
          closed_at: null,
          approved_at: null,
          approved_by: null,
          created_at: expect.any(String),
          updated_at: expect.any(String),
          created_by: user.id,
          updated_by: user.id,
          voided_at: null,
          voided_by: null,
          void_reason: null,
          supersedes_id: null,
          cancelled_at: null,
          cancelled_by: null,
          cancellation_reason: null,
        },
        ...input,
        terms: "Sem exposição ao sol",
        notes: "Transporte especializado",
      });
    });

    test("Reject a missing direction", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          counterparty_agent_id: agent.id,
          purpose: "Estudo",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo direction é inválido.",
        action: "Informe incoming ou outgoing.",
        status_code: 400,
      });
    });

    test("Reject an unknown direction", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{
            direction: "outgoing",
            counterparty_agent_id: agent.id,
            purpose: "Empréstimo para exposição",
          },
          direction: "internal",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo direction é inválido.",
        action: "Informe incoming ou outgoing.",
        status_code: 400,
      });
    });

    test("Reject a missing counterparty", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ direction: "incoming", purpose: "Estudo" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo counterparty_agent_id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });

    test("Reject a null counterparty", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{
            direction: "outgoing",
            counterparty_agent_id: agent.id,
            purpose: "Empréstimo para exposição",
          },
          counterparty_agent_id: null,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo counterparty_agent_id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });

    test("Reject an empty purpose", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{
            direction: "outgoing",
            counterparty_agent_id: agent.id,
            purpose: "Empréstimo para exposição",
          },
          purpose: "   ",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo purpose é inválido.",
        action: "Informe a finalidade do empréstimo.",
        status_code: 400,
      });
    });

    test("Reject a non-text purpose", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{
            direction: "outgoing",
            counterparty_agent_id: agent.id,
            purpose: "Empréstimo para exposição",
          },
          purpose: 12,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo purpose é inválido.",
        action: "Informe a finalidade do empréstimo.",
        status_code: 400,
      });
    });

    test("Reject impossible calendar dates", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{
            direction: "outgoing",
            counterparty_agent_id: agent.id,
            purpose: "Empréstimo para exposição",
          },
          starts_on: "2027-02-30",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo starts_on é inválido.",
        action: "Informe uma data válida no formato YYYY-MM-DD ou null.",
        status_code: 400,
      });
    });

    test("Reject a return date before the start", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{
            direction: "outgoing",
            counterparty_agent_id: agent.id,
            purpose: "Empréstimo para exposição",
          },
          starts_on: "2027-02-10",
          due_on: "2027-02-09",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo due_on é inválido.",
        action:
          "A devolução prevista não pode ser anterior ao início previsto.",
        status_code: 400,
      });
    });

    test("Reject non-text terms", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{
            direction: "outgoing",
            counterparty_agent_id: agent.id,
            purpose: "Empréstimo para exposição",
          },
          terms: [],
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo terms é inválido.",
        action: "Informe um texto ou null.",
        status_code: 400,
      });
    });

    test("Reject invalid contact ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{
            direction: "outgoing",
            counterparty_agent_id: agent.id,
            purpose: "Empréstimo para exposição",
          },
          contact_agent_id: "bad",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo contact_agent_id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });

    test("Reject a missing agreement document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{
            direction: "outgoing",
            counterparty_agent_id: agent.id,
            purpose: "Empréstimo para exposição",
          },
          agreement_document_id: randomUUID(),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo agreement_document_id é inválido.",
        action: "Selecione um documento não excluído.",
        status_code: 400,
      });
    });

    test("Reject a missing insurance document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{
            direction: "outgoing",
            counterparty_agent_id: agent.id,
            purpose: "Empréstimo para exposição",
          },
          insurance_document_id: randomUUID(),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo insurance_document_id é inválido.",
        action: "Selecione um documento não excluído.",
        status_code: 400,
      });
    });

    test("Reject a missing exhibition", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{
            direction: "outgoing",
            counterparty_agent_id: agent.id,
            purpose: "Empréstimo para exposição",
          },
          exhibition_id: randomUUID(),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo exhibition_id é inválido.",
        action: "Selecione uma exposição não excluída e não cancelada.",
        status_code: 400,
      });
    });

    test("Reject an inactive counterparty", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent({ is_active: false });
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          direction: "outgoing",
          counterparty_agent_id: agent.id,
          purpose: "Empréstimo para exposição",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo counterparty_agent_id é inválido.",
        action: "Selecione um agente ativo e não excluído.",
        status_code: 400,
      });
    });

    test("Reject a deleted insurance document", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const document = await orchestrator.createDocument();
      await database.query({
        text: "UPDATE documents SET deleted_at=now(),deleted_by=$2 WHERE id=$1",
        values: [document.id, user.id],
      });
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{
            direction: "outgoing",
            counterparty_agent_id: agent.id,
            purpose: "Empréstimo para exposição",
          },
          insurance_document_id: document.id,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo insurance_document_id é inválido.",
        action: "Selecione um documento não excluído.",
        status_code: 400,
      });
    });

    test("Reject a cancelled exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const exhibition = await orchestrator.createExhibition();
      await database.query({
        text: "UPDATE exhibitions SET status='cancelled',cancelled_at=now(),cancelled_by=$2,cancellation_reason='Cancelada' WHERE id=$1",
        values: [exhibition.id, user.id],
      });
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{
            direction: "outgoing",
            counterparty_agent_id: agent.id,
            purpose: "Empréstimo para exposição",
          },
          exhibition_id: exhibition.id,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo exhibition_id é inválido.",
        action: "Selecione uma exposição não excluída e não cancelada.",
        status_code: 400,
      });
    });

    test("Read permission does not grant creation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:loans".',
        status_code: 403,
      });
    });

    test("Generate distinct loan numbers for simultaneous creations", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const agent = await orchestrator.createAnAgent();
      const responses = await Promise.all(
        [1, 2].map(() =>
          fetch(`${webserver.origin}/api/v1/loans`, {
            method: "POST",
            headers: {
              Cookie: `session_id=${session.token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              direction: "outgoing",
              counterparty_agent_id: agent.id,
              purpose: "Empréstimo para exposição",
            }),
          }),
        ),
      );
      const responseBodies = await Promise.all(
        responses.map((response) => response.json()),
      );
      expect(responses.map((response) => response.status)).toEqual([201, 201]);
      expect(responseBodies).toEqual([
        {
          id: expect.any(String),
          loan_number: expect.stringMatching(/^EM-\d{6,}$/),
          direction: "outgoing",
          counterparty_agent_id: agent.id,
          contact_agent_id: null,
          purpose: "Empréstimo para exposição",
          starts_on: null,
          due_on: null,
          agreement_document_id: null,
          insurance_document_id: null,
          exhibition_id: null,
          terms: null,
          notes: null,
          status: "draft",
          closed_at: null,
          approved_at: null,
          approved_by: null,
          created_at: expect.any(String),
          updated_at: expect.any(String),
          created_by: user.id,
          updated_by: user.id,
          voided_at: null,
          voided_by: null,
          void_reason: null,
          supersedes_id: null,
          cancelled_at: null,
          cancelled_by: null,
          cancellation_reason: null,
        },
        {
          id: expect.any(String),
          loan_number: expect.stringMatching(/^EM-\d{6,}$/),
          direction: "outgoing",
          counterparty_agent_id: agent.id,
          contact_agent_id: null,
          purpose: "Empréstimo para exposição",
          starts_on: null,
          due_on: null,
          agreement_document_id: null,
          insurance_document_id: null,
          exhibition_id: null,
          terms: null,
          notes: null,
          status: "draft",
          closed_at: null,
          approved_at: null,
          approved_by: null,
          created_at: expect.any(String),
          updated_at: expect.any(String),
          created_by: user.id,
          updated_by: user.id,
          voided_at: null,
          voided_by: null,
          void_reason: null,
          supersedes_id: null,
          cancelled_at: null,
          cancelled_by: null,
          cancellation_reason: null,
        },
      ]);
      expect(new Set(responseBodies.map((body) => body.loan_number)).size).toBe(
        2,
      );
    });
  });
});
