import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";
import database from "infra/database";
import auditEvent from "models/audit-event";
beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});
describe("POST /api/v1/acquisition_items/[id]/void", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access acquisition items", async () => {
      const item = await orchestrator.createAcquisitionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items/${item.id}/void`,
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
          'Verifique se seu usuário possui a feature "void:acquisition_items".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access acquisition items", async () => {
      const item = await orchestrator.createAcquisitionItem();
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items/${item.id}/void`,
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
          'Verifique se seu usuário possui a feature "void:acquisition_items".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["void:acquisition_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items/invalid/void`,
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
        message: "O campo id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });
    test("Reject missing link", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["void:acquisition_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items/00000000-0000-0000-0000-000000000000/void`,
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
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Vínculo de aquisição não encontrado.",
        action: "Verifique se o identificador do vínculo está correto.",
        status_code: 404,
      });
    });
    test("Invalidate draft link with audit while retaining the item", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["void:acquisition_items"],
      });
      const item = await orchestrator.createAcquisitionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items/${item.id}/void`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: " Item incorreto " }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        voided_at: expect.any(String),
        voided_by: user.id,
        void_reason: "Item incorreto",
        updated_by: user.id,
        updated_at: expect.any(String),
      });
      const events = await auditEvent.listAll({
        request_id: response.headers.get("x-request-id")!,
      });
      expect(events).toHaveLength(1);
      expect(events[0].action).toBe("void");
      expect(events[0].reason).toBe("Item incorreto");
    });
    test("Require justification", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["void:acquisition_items"],
      });
      const item = await orchestrator.createAcquisitionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items/${item.id}/void`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: " " }),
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
    test("Reject mutation on approved acquisition", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["void:acquisition_items"],
      });
      const item = await orchestrator.createAcquisitionItem();
      await database.query({
        text: "UPDATE acquisitions SET status='approved',approved_at=now(),approved_by=created_by WHERE id=$1",
        values: [item.acquisition_id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items/${item.id}/void`,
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
        message: "O campo acquisition_id é inválido.",
        action: "Selecione uma aquisição em rascunho e não invalidada.",
        status_code: 400,
      });
    });
    test("Reject mutation on cancelled acquisition", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["void:acquisition_items"],
      });
      const item = await orchestrator.createAcquisitionItem();
      await database.query({
        text: "UPDATE acquisitions SET status='cancelled',cancelled_at=now(),cancelled_by=created_by,cancellation_reason='Teste' WHERE id=$1",
        values: [item.acquisition_id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items/${item.id}/void`,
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
        message: "O campo acquisition_id é inválido.",
        action: "Selecione uma aquisição em rascunho e não invalidada.",
        status_code: 400,
      });
    });
    test("Read permission does not grant write access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:acquisition_items"],
      });
      const item = await orchestrator.createAcquisitionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items/${item.id}/void`,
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
          'Verifique se seu usuário possui a feature "void:acquisition_items".',
        status_code: 403,
      });
    });
  });
});
