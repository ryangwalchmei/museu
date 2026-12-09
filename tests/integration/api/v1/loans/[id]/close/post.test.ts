import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import webserver from "infra/webserver";
import loan from "models/core/loan";
import loanItem from "models/core/loan-item";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/loans/[id]/close", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access this operation", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${randomUUID()}/close`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "close:loans".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access this operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${randomUUID()}/close`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({}),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "close:loans".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Complete the operation with server-controlled fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["close:loans"],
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
      await loanItem.receive(item.id, "2026-01-03T10:00:00Z", context);
      await loanItem.returnItem(item.id, "2026-01-04T10:00:00Z", context);
      const before = await loan.findOneById(parent.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${parent.id}/close`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({}),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(before)),
        status: "closed",
        closed_at: expect.any(String),
        updated_at: expect.any(String),
        updated_by: user.id,
      });
    });

    test("Reject closure while a partially returned loan has an unresolved item", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["close:loans"],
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
      await orchestrator.createLoanItem({ loan_id: parent.id });
      await loan.approve(parent.id, context);
      await loan.activate(parent.id, context);
      await loanItem.dispatch(item.id, "2026-01-02T10:00:00Z", context);
      await loanItem.receive(item.id, "2026-01-03T10:00:00Z", context);
      await loanItem.returnItem(item.id, "2026-01-04T10:00:00Z", context);
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${parent.id}/close`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({}),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action: "Resolva todos os itens antes de encerrar o empréstimo.",
        status_code: 400,
      });
    });

    test("Close with returned and cancelled items without inventing returns", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["close:loans"],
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
      const second = await orchestrator.createLoanItem({ loan_id: parent.id });
      await loanItem.cancel(second.id, "Sem transporte", context);
      await loan.approve(parent.id, context);
      await loan.activate(parent.id, context);
      await loanItem.dispatch(item.id, "2026-01-02T10:00:00Z", context);
      await loanItem.receive(item.id, "2026-01-03T10:00:00Z", context);
      await loanItem.returnItem(item.id, "2026-01-04T10:00:00Z", context);
      const before = await loan.findOneById(parent.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${parent.id}/close`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({}),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(before)),
        status: "closed",
        closed_at: expect.any(String),
        updated_at: expect.any(String),
        updated_by: user.id,
      });
      expect((await loanItem.findOneById(second.id)).returned_at).toBeNull();
    });

    test("Read permission does not grant this operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${randomUUID()}/close`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({}),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "close:loans".',
        status_code: 403,
      });
    });
  });
});
