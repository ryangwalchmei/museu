import database from "infra/database";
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

describe("POST /api/v1/loan_items/[id]/dispatch", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access this operation", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${randomUUID()}/dispatch`,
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
          'Verifique se seu usuário possui a feature "dispatch:loan_items".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access this operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${randomUUID()}/dispatch`,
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
          'Verifique se seu usuário possui a feature "dispatch:loan_items".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Advance only the expected stage and preserve the chronological dates", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["dispatch:loan_items"],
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

      const before = await loanItem.findOneById(item.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${item.id}/dispatch`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ dispatched_at: "2026-01-04T10:00:00Z" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(before)),
        status: "dispatched",
        dispatched_at: "2026-01-04T10:00:00.000Z",
        updated_at: expect.any(String),
        updated_by: user.id,
      });
    });

    test("Reject an inactive parent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["dispatch:loan_items"],
      });
      const item = await orchestrator.createLoanItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${item.id}/dispatch`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ dispatched_at: "2026-01-04T10:00:00Z" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo loan_id é inválido.",
        action: "Selecione um empréstimo não invalidado no estado: active.",
        status_code: 400,
      });
    });

    test("Reject a future timestamp", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["dispatch:loan_items"],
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
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${item.id}/dispatch`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ dispatched_at: "2999-01-01T00:00:00Z" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo dispatched_at é inválido.",
        action: "Informe uma data e hora UTC válida, não futura.",
        status_code: 400,
      });
    });

    test("Reject repeating the same stage", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["dispatch:loan_items"],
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

      await loanItem.dispatch(item.id, "2026-01-04T10:00:00Z", context);
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${item.id}/dispatch`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ dispatched_at: "2026-01-04T10:00:00Z" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action: "Esta operação exige um item no estado planned.",
        status_code: 400,
      });
    });

    test("Record only one dispatch under concurrent requests", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["dispatch:loan_items"],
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
      const responses = await Promise.all(
        [1, 2].map(() =>
          fetch(`${webserver.origin}/api/v1/loan_items/${item.id}/dispatch`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: `session_id=${session.token}`,
            },
            body: JSON.stringify({ dispatched_at: "2026-01-02T10:00:00Z" }),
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
        status: "dispatched",
        dispatched_at: "2026-01-02T10:00:00.000Z",
        updated_by: user.id,
        updated_at: expect.any(String),
      });
      expect(
        bodies[responses.findIndex((response) => response.status === 400)],
      ).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action: "Esta operação exige um item no estado planned.",
        status_code: 400,
      });
      const events = await database.query({
        text: "SELECT action FROM audit_events WHERE entity_id=$1 AND action='update'",
        values: [item.id],
      });
      expect(events.rows).toEqual([{ action: "update" }]);
    });

    test("Reject dispatch when a catalogue item has become inactive", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["dispatch:loan_items"],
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
      await database.query({
        text: "UPDATE collection_items SET is_active=false WHERE id=$1",
        values: [item.item_id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${item.id}/dispatch`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ dispatched_at: "2026-01-02T10:00:00Z" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo item_id é inválido.",
        action: "Selecione um item ativo e não excluído.",
        status_code: 400,
      });
    });

    test("Roll back dispatch when auditing fails", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["dispatch:loan_items"],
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
      await database.query(
        "ALTER TABLE audit_events ADD CONSTRAINT loan_items_test_audit_failure CHECK (NOT (entity_type='loan_items' AND action='update')) NOT VALID",
      );
      try {
        const response = await fetch(
          `${webserver.origin}/api/v1/loan_items/${item.id}/dispatch`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: `session_id=${session.token}`,
            },
            body: JSON.stringify({ dispatched_at: "2026-01-02T10:00:00Z" }),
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
        expect(await loanItem.findOneById(item.id)).toEqual(item);
      } finally {
        await database.query(
          "ALTER TABLE audit_events DROP CONSTRAINT loan_items_test_audit_failure",
        );
      }
    });

    test("Read permission does not grant this operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loan_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items/${randomUUID()}/dispatch`,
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
          'Verifique se seu usuário possui a feature "dispatch:loan_items".',
        status_code: 403,
      });
    });
  });
});
