import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import storage from "infra/storage";
import webserver from "infra/webserver";
import document from "models/core/document";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  await orchestrator.deleteDocumentStorageObjects();
});
afterAll(async () => {
  await orchestrator.deleteDocumentStorageObjects();
});

describe("DELETE /api/v1/documents/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access documents", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/00000000-0000-0000-0000-000000000000`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: { "Content-Type": "application/json" },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "delete:documents".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access documents", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await fetch(
        `${webserver.origin}/api/v1/documents/00000000-0000-0000-0000-000000000000`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "delete:documents".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Soft delete and record the responsible user while retaining the file", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:documents"],
      });
      const existing = await orchestrator.createDocumentWithFile();
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.text();
      expect(response.status).toBe(204);
      expect(responseBody).toEqual("");
      const result = await database.query({
        text: "SELECT * FROM documents WHERE id = $1;",
        values: [existing.id],
      });
      const currentSession = await database.query({
        text: "SELECT user_id FROM sessions WHERE token = $1;",
        values: [session.token],
      });
      expect(result.rows[0]).toEqual({
        ...existing,
        deleted_at: expect.any(Date),
        deleted_by: currentSession.rows[0].user_id,
        updated_at: expect.any(Date),
      });
      expect(await storage.exists(existing.storage_key!)).toBe(true);
    });
    test("Read permission does not grant delete access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const existing = await orchestrator.createDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "delete:documents".',
        status_code: 403,
      });
    });
    test("Reject repeated deletion", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:documents"],
      });
      const existing = await orchestrator.createDocument();
      const { user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:documents"],
      });
      await document.softDelete(existing.id, user.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Documento não encontrado.",
        action: "Verifique se o identificador do documento está correto.",
        status_code: 404,
      });
    });
    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:documents"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/documents/invalid`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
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
  });
});
