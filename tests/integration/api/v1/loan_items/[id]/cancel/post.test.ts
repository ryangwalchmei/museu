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

describe("POST /api/v1/loan_items/[id]/cancel", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access this operation", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${randomUUID()}/cancel`,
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
        action:
          'Verifique se seu usuário possui a feature "cancel:loan_items".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access this operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${randomUUID()}/cancel`,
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
        action:
          'Verifique se seu usuário possui a feature "cancel:loan_items".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Preserve the link with reason and responsible user", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:loan_items"],
      });
      const item = await orchestrator.createLoanItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${item.id}/cancel`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: " Motivo " }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        status: "cancelled",
        cancelled_at: expect.any(String),
        cancelled_by: user.id,
        cancellation_reason: "Motivo",
        updated_at: expect.any(String),
        updated_by: user.id,
      });
    });

    test("Require a justification", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:loan_items"],
      });
      const item = await orchestrator.createLoanItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${item.id}/cancel`,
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
        message: "Justificativa obrigatória.",
        action: "Informe o motivo da operação.",
        status_code: 400,
      });
    });

    test("Reject invalidation or cancellation after dispatch", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:loan_items"],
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
        `${webserver.origin}/api/v1/loan_items/${item.id}/cancel`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: "Motivo" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action: "Esta operação exige um item planejado, ainda não expedido.",
        status_code: 400,
      });
    });

    test("Read permission does not grant this operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loan_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${randomUUID()}/cancel`,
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
        action:
          'Verifique se seu usuário possui a feature "cancel:loan_items".',
        status_code: 403,
      });
    });
  });
});
