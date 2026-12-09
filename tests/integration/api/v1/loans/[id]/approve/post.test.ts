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

describe("POST /api/v1/loans/[id]/approve", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access this operation", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${randomUUID()}/approve`,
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
        action: 'Verifique se seu usuário possui a feature "approve:loans".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access this operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${randomUUID()}/approve`,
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
        action: 'Verifique se seu usuário possui a feature "approve:loans".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Complete the operation with server-controlled fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["approve:loans"],
      });
      const document = await orchestrator.createDocument();
      const parent = await orchestrator.createLoan({
        starts_on: "2026-01-01",
        due_on: "2026-12-31",
        agreement_document_id: document.id,
        insurance_document_id: document.id,
      });
      await orchestrator.createLoanItem({ loan_id: parent.id });
      const before = await loan.findOneById(parent.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${parent.id}/approve`,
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
        status: "approved",
        approved_at: expect.any(String),
        approved_by: user.id,
        updated_at: expect.any(String),
        updated_by: user.id,
      });
    });

    test("Reject approval without required dates", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["approve:loans"],
      });
      const parent = await orchestrator.createLoan();
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${parent.id}/approve`,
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
        message: "O campo starts_on é inválido.",
        action:
          "Informe as datas de início e devolução antes de aprovar ou ativar.",
        status_code: 400,
      });
    });

    test("Reject approval without insurance", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["approve:loans"],
      });
      const document = await orchestrator.createDocument();
      const parent = await orchestrator.createLoan({
        starts_on: "2026-01-01",
        due_on: "2026-12-31",
        agreement_document_id: document.id,
        insurance_document_id: document.id,
      });
      await orchestrator.createLoanItem({ loan_id: parent.id });
      const context = { actor_type: "user" as const, actor_user_id: user.id };
      await loan.update(parent.id, { insurance_document_id: null }, context);
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${parent.id}/approve`,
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
        message: "O campo agreement_document_id é inválido.",
        action: "Vincule o acordo e o seguro antes de aprovar ou ativar.",
        status_code: 400,
      });
    });

    test("Reject approval with no valid planned items", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["approve:loans"],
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
      await loanItem.invalidate(item.id, "Erro", context);
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${parent.id}/approve`,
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
        message: "O campo items é inválido.",
        action: "Vincule pelo menos um item não cancelado ao empréstimo.",
        status_code: 400,
      });
    });

    test("Read permission does not grant this operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${randomUUID()}/approve`,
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
        action: 'Verifique se seu usuário possui a feature "approve:loans".',
        status_code: 403,
      });
    });
  });
});
