import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import database from "infra/database";
import webserver from "infra/webserver";
import loan from "models/core/loan";
import loanItem from "models/core/loan-item";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/loan_items", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access this operation", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/loan_items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:loan_items".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access this operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/loan_items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({}),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:loan_items".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Create a planned item with exact decimal value and server-controlled fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:loan_items"],
      });
      const parent = await orchestrator.createLoan();
      const catalogueItem = await orchestrator.createCollectionItem();
      const response = await fetch(`${webserver.origin}/api/v1/loan_items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          loan_id: parent.id,
          item_id: catalogueItem.id,
          agreed_value: "123.45",
          currency: "BRL",
          special_conditions: " Embalagem especial ",
          status: "returned",
          dispatched_at: new Date(),
          created_by: randomUUID(),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        loan_id: parent.id,
        item_id: catalogueItem.id,
        status: "planned",
        agreed_value: "123.45",
        currency: "BRL",
        special_conditions: "Embalagem especial",
        dispatched_at: null,
        received_at: null,
        returned_at: null,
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
      const events = await database.query({
        text: "SELECT action, actor_user_id FROM audit_events WHERE entity_id=$1",
        values: [responseBody.id],
      });
      expect(events.rows).toEqual([
        { action: "create", actor_user_id: user.id },
      ]);
    });

    test("Reject a duplicate valid link", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loan_items"],
      });
      const item = await orchestrator.createLoanItem();
      const response = await fetch(`${webserver.origin}/api/v1/loan_items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ loan_id: item.loan_id, item_id: item.item_id }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo item_id é inválido.",
        action: "Este item já possui um vínculo válido neste empréstimo.",
        status_code: 400,
      });
    });

    test("Reject a missing parent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loan_items"],
      });
      const catalogueItem = await orchestrator.createCollectionItem();
      const response = await fetch(`${webserver.origin}/api/v1/loan_items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          loan_id: randomUUID(),
          item_id: catalogueItem.id,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo loan_id é inválido.",
        action: "Selecione um empréstimo não invalidado no estado: draft.",
        status_code: 400,
      });
    });

    test("Reject a missing catalogue item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loan_items"],
      });
      const parent = await orchestrator.createLoan();
      await orchestrator.createCollectionItem();
      const response = await fetch(`${webserver.origin}/api/v1/loan_items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ loan_id: parent.id, item_id: randomUUID() }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo item_id é inválido.",
        action: "Selecione um item ativo e não excluído.",
        status_code: 400,
      });
    });

    test("Reject value without currency", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loan_items"],
      });
      const parent = await orchestrator.createLoan();
      const catalogueItem = await orchestrator.createCollectionItem();
      const response = await fetch(`${webserver.origin}/api/v1/loan_items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          loan_id: parent.id,
          item_id: catalogueItem.id,
          agreed_value: "5.00",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo currency é inválido.",
        action: "Informe valor e moeda juntos ou deixe ambos vazios.",
        status_code: 400,
      });
    });

    test("Reject negative value", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loan_items"],
      });
      const parent = await orchestrator.createLoan();
      const catalogueItem = await orchestrator.createCollectionItem();
      const response = await fetch(`${webserver.origin}/api/v1/loan_items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          loan_id: parent.id,
          item_id: catalogueItem.id,
          agreed_value: "-1.00",
          currency: "BRL",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo agreed_value é inválido.",
        action:
          "Informe um valor não negativo como texto decimal, com até 16 inteiros e 2 casas decimais.",
        status_code: 400,
      });
    });

    test("Reject fractional cents instead of silently rounding", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loan_items"],
      });
      const parent = await orchestrator.createLoan();
      const catalogueItem = await orchestrator.createCollectionItem();
      const response = await fetch(`${webserver.origin}/api/v1/loan_items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          loan_id: parent.id,
          item_id: catalogueItem.id,
          agreed_value: "1.005",
          currency: "BRL",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo agreed_value é inválido.",
        action:
          "Informe um valor não negativo como texto decimal, com até 16 inteiros e 2 casas decimais.",
        status_code: 400,
      });
    });

    test("Reject additions after approval", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:loan_items"],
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
      await loan.approve(parent.id, context);
      const catalogueItem = await orchestrator.createCollectionItem();
      const response = await fetch(`${webserver.origin}/api/v1/loan_items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ loan_id: parent.id, item_id: catalogueItem.id }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo loan_id é inválido.",
        action: "Selecione um empréstimo não invalidado no estado: draft.",
        status_code: 400,
      });
    });

    test("Allow a replacement after invalidation while preserving the original", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:loan_items"],
      });
      const item = await orchestrator.createLoanItem();
      await loanItem.invalidate(item.id, "Vínculo incorreto", {
        actor_type: "user" as const,
        actor_user_id: user.id,
      });
      const response = await fetch(`${webserver.origin}/api/v1/loan_items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ loan_id: item.loan_id, item_id: item.item_id }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        id: expect.any(String),
        created_at: expect.any(String),
        updated_at: expect.any(String),
        created_by: user.id,
        updated_by: user.id,
      });
      expect(responseBody.id).not.toBe(item.id);
      const original = await loanItem.findOneById(item.id);
      expect(original.void_reason).toBe("Vínculo incorreto");
    });

    test("Keep only one valid link under concurrent creation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loan_items"],
      });
      const parent = await orchestrator.createLoan();
      const catalogueItem = await orchestrator.createCollectionItem();
      const responses = await Promise.all(
        [1, 2].map(() =>
          fetch(`${webserver.origin}/api/v1/loan_items`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: `session_id=${session.token}`,
            },
            body: JSON.stringify({
              loan_id: parent.id,
              item_id: catalogueItem.id,
            }),
          }),
        ),
      );
      const bodies = await Promise.all(
        responses.map((response) => response.json()),
      );
      expect(responses.map((response) => response.status).sort()).toEqual([
        201, 400,
      ]);
      expect(
        bodies[responses.findIndex((response) => response.status === 400)],
      ).toEqual({
        name: "ValidationError",
        message: "O campo item_id é inválido.",
        action: "Este item já possui um vínculo válido neste empréstimo.",
        status_code: 400,
      });
      const saved = await loanItem.listAll({ loan_id: parent.id });
      expect(saved).toHaveLength(1);
    });

    test("Read permission does not grant this operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loan_items"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/loan_items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({}),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:loan_items".',
        status_code: 403,
      });
    });
  });
});
