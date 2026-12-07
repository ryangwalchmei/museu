import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";
import auditEvent from "models/audit-event";
import database from "infra/database";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/acquisitions/[id]/cancel", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access acquisitions", async () => {
      const item = await orchestrator.createAcquisition();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "cancel:acquisitions".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access acquisitions", async () => {
      const item = await orchestrator.createAcquisition();
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/cancel`,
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
        action:
          'Verifique se seu usuário possui a feature "cancel:acquisitions".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:acquisitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/invalid/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Correção", notes: "Teste" }),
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
    test("Reject missing acquisition", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:acquisitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/00000000-0000-0000-0000-000000000000/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Correção", notes: "Teste" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Aquisição não encontrada.",
        action: "Verifique se o identificador da aquisição está correto.",
        status_code: 404,
      });
    });
    test("Cancel draft with justification and audit", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: " Sem continuidade " }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        status: "cancelled",
        cancelled_at: expect.any(String),
        cancelled_by: user.id,
        cancellation_reason: "Sem continuidade",
        updated_by: user.id,
        updated_at: expect.any(String),
      });
      const events = await auditEvent.listAll({
        request_id: response.headers.get("x-request-id")!,
      });
      expect(events).toHaveLength(1);
      expect(events[0].action).toBe("cancel");
      expect(events[0].reason).toBe("Sem continuidade");
    });
    test("Reject cancel on approved acquisition", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      await database.query({
        text: "UPDATE acquisitions SET status='approved', approved_at=now(), approved_by=created_by WHERE id=$1",
        values: [item.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ notes: "Teste", reason: "Teste" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Esta aquisição não está em rascunho.",
        action:
          "Somente aquisições em rascunho e não invalidadas podem ser alteradas ou canceladas.",
        status_code: 400,
      });
    });
    test("Reject cancel on cancelled acquisition", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      await database.query({
        text: "UPDATE acquisitions SET status='cancelled', cancelled_at=now(), cancelled_by=created_by, cancellation_reason='Teste' WHERE id=$1",
        values: [item.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ notes: "Teste", reason: "Teste" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Esta aquisição não está em rascunho.",
        action:
          "Somente aquisições em rascunho e não invalidadas podem ser alteradas ou canceladas.",
        status_code: 400,
      });
    });
    test("Read permission does not grant mutation access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ notes: "Teste", reason: "Teste" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "cancel:acquisitions".',
        status_code: 403,
      });
    });

    test("Reject cancellation without justification", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "   " }),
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

    test("Reject cancellation of an invalidated draft", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      await database.query({
        text: "UPDATE acquisitions SET voided_at=now(), voided_by=created_by, void_reason='Retificação' WHERE id=$1",
        values: [item.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/cancel`,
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
        message: "Esta aquisição não está em rascunho.",
        action:
          "Somente aquisições em rascunho e não invalidadas podem ser alteradas ou canceladas.",
        status_code: 400,
      });
    });
  });
});
