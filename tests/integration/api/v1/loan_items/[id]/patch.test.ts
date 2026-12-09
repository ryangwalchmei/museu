import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import webserver from "infra/webserver";
import loan from "models/core/loan";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("PATCH /api/v1/loan_items/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access this operation", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${randomUUID()}`,
        {
          method: "PATCH",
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
          'Verifique se seu usuário possui a feature "update:loan_items".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access this operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${randomUUID()}`,
        {
          method: "PATCH",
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
          'Verifique se seu usuário possui a feature "update:loan_items".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Update conditions without changing parent, item or state", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:loan_items"],
      });
      const item = await orchestrator.createLoanItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${item.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            special_conditions: " Caixa rígida ",
            loan_id: randomUUID(),
            item_id: randomUUID(),
            status: "returned",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        special_conditions: "Caixa rígida",
        updated_at: expect.any(String),
        updated_by: user.id,
      });
    });

    test("Validate the merged value and currency", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:loan_items"],
      });
      const item = await orchestrator.createLoanItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${item.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ currency: "BRL" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo currency é inválido.",
        action: "Informe valor e moeda juntos ou deixe ambos vazios.",
        status_code: 400,
      });
    });

    test("Reject editing after approval", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:loan_items"],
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
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${item.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ special_conditions: "Mudança" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo loan_id é inválido.",
        action: "Selecione um empréstimo não invalidado no estado: draft.",
        status_code: 400,
      });
    });

    test("Read permission does not grant this operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loan_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${randomUUID()}`,
        {
          method: "PATCH",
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
          'Verifique se seu usuário possui a feature "update:loan_items".',
        status_code: 403,
      });
    });
  });
});
