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

describe("GET /api/v1/loans/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access loans", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/11111111-1111-4111-8111-111111111111`,
        { method: "GET", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:loans".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access loans", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/11111111-1111-4111-8111-111111111111`,
        {
          method: "GET",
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
        action: 'Verifique se seu usuário possui a feature "read:loans".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Read full internal loan details", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const item = await orchestrator.createLoan({
        notes: "Condições internas",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${item.id}`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual(JSON.parse(JSON.stringify(item)));
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });

    test("Keep cancelled loans visible in history", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const item = await orchestrator.createLoan();
      await database.query({
        text: "UPDATE loans SET status='cancelled',cancelled_at=now(),cancelled_by=$2,cancellation_reason='Projeto cancelado' WHERE id=$1",
        values: [item.id, user.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${item.id}`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        status: "cancelled",
        cancelled_at: expect.any(String),
        cancelled_by: user.id,
        cancellation_reason: "Projeto cancelado",
      });
    });

    test("Reject an invalid loan ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/loans/invalid`, {
        method: "GET",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });

    test("Return not found for an unknown loan", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${randomUUID()}`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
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

    test("Creation permission does not grant reading", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${randomUUID()}`,
        {
          method: "GET",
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
        action: 'Verifique se seu usuário possui a feature "read:loans".',
        status_code: 403,
      });
    });

    test("Do not expose a deletion operation for loans", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const item = await orchestrator.createLoan();
      const response = await fetch(
        `${webserver.origin}/api/v1/loans/${item.id}`,
        {
          method: "DELETE",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(405);
      expect(responseBody).toEqual({
        name: "MethodNotAllowedError",
        message: "Método não permitido para este endpoint.",
        action:
          "Verifique se o método HTTP enviado é válido para este endpoint.",
        status_code: 405,
      });
      const saved = await database.query({
        text: "SELECT id FROM loans WHERE id=$1",
        values: [item.id],
      });
      expect(saved.rows).toEqual([{ id: item.id }]);
    });
  });
});
