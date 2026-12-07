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

describe("PATCH /api/v1/acquisitions/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access acquisitions", async () => {
      const item = await orchestrator.createAcquisition();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:acquisitions".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access acquisitions", async () => {
      const item = await orchestrator.createAcquisition();
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}`,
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
        action:
          'Verifique se seu usuário possui a feature "update:acquisitions".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:acquisitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/invalid`,
        {
          method: "PATCH",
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
        features: ["update:acquisitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/00000000-0000-0000-0000-000000000000`,
        {
          method: "PATCH",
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
    test("Update draft and preserve server-owned fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            notes: " Atualizado ",
            status: "approved",
            acquisition_number: "FORGED",
            created_by: user.id,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        notes: "Atualizado",
        updated_by: user.id,
        updated_at: expect.any(String),
      });
      const events = await auditEvent.listAll({
        request_id: response.headers.get("x-request-id")!,
      });
      expect(events).toHaveLength(1);
      expect(events[0].action).toBe("update");
    });
    test("Reject empty update", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}`,
        {
          method: "PATCH",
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
        message: "Nenhum dado foi enviado para atualização.",
        action: "Preencha os campos requeridos e tente novamente.",
        status_code: 400,
      });
    });
    test("Reject removing currency while amount remains", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:acquisitions"],
      });
      const item = await orchestrator.createAcquisition({
        total_amount: "10.00",
        currency: "BRL",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ currency: null }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo currency é inválido.",
        action: "Informe a moeda quando houver valor monetário.",
        status_code: 400,
      });
    });
    test("Reject update on approved acquisition", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      await database.query({
        text: "UPDATE acquisitions SET status='approved', approved_at=now(), approved_by=created_by WHERE id=$1",
        values: [item.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}`,
        {
          method: "PATCH",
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
    test("Reject update on cancelled acquisition", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      await database.query({
        text: "UPDATE acquisitions SET status='cancelled', cancelled_at=now(), cancelled_by=created_by, cancellation_reason='Teste' WHERE id=$1",
        values: [item.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}`,
        {
          method: "PATCH",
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
        `${webserver.origin}/api/v1/acquisitions/${item.id}`,
        {
          method: "PATCH",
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
          'Verifique se seu usuário possui a feature "update:acquisitions".',
        status_code: 403,
      });
    });
  });
});
