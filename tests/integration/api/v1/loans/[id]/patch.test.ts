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

describe("PATCH /api/v1/loans/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access loans", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/11111111-1111-4111-8111-111111111111`,
        { method: "PATCH", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:loans".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access loans", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/11111111-1111-4111-8111-111111111111`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:loans".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Update a draft and audit before and after without accepting protected fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:loans"],
      });
      const item = await orchestrator.createLoan();
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${item.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            purpose: " Nova finalidade ",
            notes: " Transporte climatizado ",
            loan_number: "FORGED",
            status: "active",
            approved_at: new Date(),
            created_by: user.id,
            voided_at: new Date(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        purpose: "Nova finalidade",
        notes: "Transporte climatizado",
        updated_by: user.id,
        updated_at: expect.any(String),
      });
      const audit = await database.query({
        text: "SELECT action,actor_user_id,before_data,after_data FROM audit_events WHERE entity_id=$1 AND action='update'",
        values: [item.id],
      });
      expect(audit.rows).toEqual([
        {
          action: "update",
          actor_user_id: user.id,
          before_data: JSON.parse(JSON.stringify(item)),
          after_data: responseBody,
        },
      ]);
    });

    test("Clear optional links and preserve unchanged dates", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:loans"],
      });
      const document = await orchestrator.createDocument();
      const item = await orchestrator.createLoan({
        agreement_document_id: document.id,
        starts_on: "2027-01-01",
        due_on: "2027-02-01",
        terms: "Condições",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${item.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ agreement_document_id: null, terms: null }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        agreement_document_id: null,
        terms: null,
        updated_by: user.id,
        updated_at: expect.any(String),
      });
    });

    test("Validate partial dates against the saved start date", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:loans"],
      });
      const item = await orchestrator.createLoan({
        starts_on: "2027-01-10",
        due_on: "2027-01-20",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${item.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ due_on: "2027-01-09" }),
        },
      );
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

    test("Reject removal of the required counterparty", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:loans"],
      });
      const item = await orchestrator.createLoan();
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${item.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ counterparty_agent_id: null }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo counterparty_agent_id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });

    test("Reject a patch with no editable fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:loans"],
      });
      const item = await orchestrator.createLoan();
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${item.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ status: "approved" }),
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

    test("Reject editing an approved loan", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:loans"],
      });
      const item = await orchestrator.createLoan();
      await database.query({
        text: "UPDATE loans SET status='approved',approved_at=now(),approved_by=$2 WHERE id=$1",
        values: [item.id, user.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${item.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ purpose: "Mudança" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action:
          "Esta operação exige um empréstimo em rascunho e não invalidado.",
        status_code: 400,
      });
    });

    test("Reject editing an invalidated draft", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:loans"],
      });
      const item = await orchestrator.createLoan();
      await database.query({
        text: "UPDATE loans SET voided_at=now(),voided_by=$2,void_reason='Correção' WHERE id=$1",
        values: [item.id, user.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${item.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ purpose: "Mudança" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action:
          "Esta operação exige um empréstimo em rascunho e não invalidado.",
        status_code: 400,
      });
    });

    test("Read permission does not grant editing", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${randomUUID()}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ purpose: "Mudança" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:loans".',
        status_code: 403,
      });
    });

    test("Return not found when updating an unknown loan", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${randomUUID()}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ purpose: "Mudança" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Empréstimo não encontrado.",
        action: "Verifique se o identificador do empréstimo está correto.",
        status_code: 404,
      });
    });
  });
});
