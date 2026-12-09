import loan from "models/core/loan";
import loanItem from "models/core/loan-item";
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

describe("POST /api/v1/loans/[id]/cancel", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access loans", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/11111111-1111-4111-8111-111111111111/cancel`,
        { method: "POST", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "cancel:loans".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access loans", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/11111111-1111-4111-8111-111111111111/cancel`,
        {
          method: "POST",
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
        action: 'Verifique se seu usuário possui a feature "cancel:loans".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Cancel a draft with trimmed reason and authenticated actor while preserving documents", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:loans"],
      });
      const document = await orchestrator.createDocument();
      const item = await orchestrator.createLoan({
        agreement_document_id: document.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${item.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            reason: " Projeto suspenso ",
            cancelled_by: randomUUID(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        status: "cancelled",
        cancelled_at: expect.any(String),
        cancelled_by: user.id,
        cancellation_reason: "Projeto suspenso",
        updated_by: user.id,
        updated_at: expect.any(String),
      });
      const audit = await database.query({
        text: "SELECT action,actor_user_id,reason,before_data,after_data FROM audit_events WHERE entity_id=$1 AND action='cancel'",
        values: [item.id],
      });
      expect(audit.rows).toEqual([
        {
          action: "cancel",
          actor_user_id: user.id,
          reason: "Projeto suspenso",
          before_data: JSON.parse(JSON.stringify(item)),
          after_data: responseBody,
        },
      ]);
      const savedDocument = await database.query({
        text: "SELECT deleted_at FROM documents WHERE id=$1",
        values: [document.id],
      });
      expect(savedDocument.rows).toEqual([{ deleted_at: null }]);
    });

    test("Reject cancellation without a reason", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:loans"],
      });
      const item = await orchestrator.createLoan();
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${item.id}/cancel`,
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
        message: "Justificativa obrigatória.",
        action: "Informe o motivo da operação.",
        status_code: 400,
      });
    });

    test("Reject repeated cancellation", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:loans"],
      });
      const item = await orchestrator.createLoan();
      const firstResponse = await fetch(
        `${webserver.origin}/api/v1/loans/${item.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Cancelado" }),
        },
      );
      const firstBody = await firstResponse.json();
      expect(firstResponse.status).toBe(200);
      expect(firstBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        status: "cancelled",
        cancelled_at: expect.any(String),
        cancelled_by: user.id,
        cancellation_reason: "Cancelado",
        updated_by: user.id,
        updated_at: expect.any(String),
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${item.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Repetição" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action:
          "Cancele apenas um empréstimo em rascunho, aprovado ou ativo, antes da primeira expedição.",
        status_code: 400,
      });
    });

    test("Cancel an active loan before dispatch and cancel its planned items atomically", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:loans"],
      });
      const document = await orchestrator.createDocument();
      const parent = await orchestrator.createLoan({
        starts_on: "2026-01-01",
        due_on: "2026-12-31",
        agreement_document_id: document.id,
        insurance_document_id: document.id,
      });
      const item = await orchestrator.createLoanItem({ loan_id: parent.id });
      const context = { actor_type: "user" as const, actor_user_id: user.id };
      await loan.approve(parent.id, context);
      const before = await loan.activate(parent.id, context);
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${parent.id}/cancel`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: "Transporte cancelado" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(before)),
        status: "cancelled",
        cancelled_at: expect.any(String),
        cancelled_by: user.id,
        cancellation_reason: "Transporte cancelado",
        updated_at: expect.any(String),
        updated_by: user.id,
      });
      const saved = await loanItem.findOneById(item.id);
      expect(saved).toEqual({
        ...item,
        status: "cancelled",
        cancelled_at: expect.any(Date),
        cancelled_by: user.id,
        cancellation_reason: "Transporte cancelado",
        updated_at: expect.any(Date),
        updated_by: user.id,
      });
      const audit = await database.query({
        text: "SELECT entity_type,action,reason FROM audit_events WHERE entity_id=ANY($1::uuid[]) AND action='cancel' ORDER BY entity_type",
        values: [[parent.id, item.id]],
      });
      expect(audit.rows).toEqual([
        {
          entity_type: "loan_items",
          action: "cancel",
          reason: "Transporte cancelado",
        },
        {
          entity_type: "loans",
          action: "cancel",
          reason: "Transporte cancelado",
        },
      ]);
    });

    test("Reject cancellation after the first dispatch", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:loans"],
      });
      const document = await orchestrator.createDocument();
      const parent = await orchestrator.createLoan({
        starts_on: "2026-01-01",
        due_on: "2026-12-31",
        agreement_document_id: document.id,
        insurance_document_id: document.id,
      });
      const item = await orchestrator.createLoanItem({ loan_id: parent.id });
      const context = { actor_type: "user" as const, actor_user_id: user.id };
      await loan.approve(parent.id, context);
      await loan.activate(parent.id, context);
      await loanItem.dispatch(item.id, "2026-01-02T10:00:00Z", context);
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${parent.id}/cancel`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: "Cancelamento" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action:
          "Um empréstimo com expedição registrada não pode ser cancelado.",
        status_code: 400,
      });
    });

    test("Allow only one of two simultaneous cancellations", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:loans"],
      });
      const item = await orchestrator.createLoan();
      const responses = await Promise.all(
        [1, 2].map(() =>
          fetch(`${webserver.origin}/api/v1/loans/${item.id}/cancel`, {
            method: "POST",
            headers: {
              Cookie: `session_id=${session.token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ reason: "Cancelado" }),
          }),
        ),
      );
      const bodies = await Promise.all(
        responses.map((response) => response.json()),
      );
      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 400,
      ]);
      expect(
        bodies[responses.findIndex((response) => response.status === 200)],
      ).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        status: "cancelled",
        cancelled_at: expect.any(String),
        cancelled_by: user.id,
        cancellation_reason: "Cancelado",
        updated_by: user.id,
        updated_at: expect.any(String),
      });
      expect(
        bodies[responses.findIndex((response) => response.status === 400)],
      ).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action:
          "Cancele apenas um empréstimo em rascunho, aprovado ou ativo, antes da primeira expedição.",
        status_code: 400,
      });
      const audit = await database.query({
        text: "SELECT count(*)::integer AS count FROM audit_events WHERE entity_id=$1 AND action='cancel'",
        values: [item.id],
      });
      expect(audit.rows).toEqual([{ count: 1 }]);
    });

    test("Read permission does not grant cancellation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${randomUUID()}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Cancelamento" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "cancel:loans".',
        status_code: 403,
      });
    });

    test("Reject an invalid loan ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/invalid/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Cancelamento" }),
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

    test("Return not found when cancelling an unknown loan", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${randomUUID()}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Cancelamento" }),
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

    test("Roll back cancellation when the audit record cannot be saved", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:loans"],
      });
      const item = await orchestrator.createLoan();
      const link = await orchestrator.createLoanItem({ loan_id: item.id });
      await database.query(
        "ALTER TABLE audit_events ADD CONSTRAINT loans_test_audit_failure CHECK (NOT (entity_type='loans' AND action='cancel')) NOT VALID",
      );
      try {
        const response = await fetch(
          `${webserver.origin}/api/v1/loans/${item.id}/cancel`,
          {
            method: "POST",
            headers: {
              Cookie: `session_id=${session.token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ reason: "Teste de atomicidade" }),
          },
        );
        const responseBody = await response.json();
        expect(response.status).toBe(500);
        expect(responseBody).toEqual({
          name: "InternalServerError",
          message: "Um erro interno não esperado aconteceu.",
          action: "Entre em contato com o suporte.",
          status_code: 500,
        });
        const saved = await database.query({
          text: "SELECT *, starts_on::text AS starts_on, due_on::text AS due_on FROM loans WHERE id=$1",
          values: [item.id],
        });
        expect(saved.rows).toEqual([item]);
        expect(await loanItem.findOneById(link.id)).toEqual(link);
        const audit = await database.query({
          text: "SELECT action FROM audit_events WHERE entity_id=$1 ORDER BY occurred_at",
          values: [item.id],
        });
        expect(audit.rows).toEqual([{ action: "create" }]);
      } finally {
        await database.query(
          "ALTER TABLE audit_events DROP CONSTRAINT loans_test_audit_failure",
        );
      }
    });
  });
});
