import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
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

describe("GET /api/v1/documents/[id]/download", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access documents", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/00000000-0000-0000-0000-000000000000/download`,
        { method: "GET", headers: {} },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:documents:public".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access documents", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await fetch(
        `${webserver.origin}/api/v1/documents/00000000-0000-0000-0000-000000000000/download`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:documents:public".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Read internal document with internal permission", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const existing = await orchestrator.createDocumentWithFile({
        access_level: "internal",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}/download`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        url: expect.any(String),
        expires_in: 3600,
      });
      expect(
        Buffer.from(await (await fetch(responseBody.url)).arrayBuffer()),
      ).toEqual(orchestrator.getTestDocumentBuffer());
    });
    test("Public reader cannot read internal document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents:public"],
      });
      const existing = await orchestrator.createDocumentWithFile({
        access_level: "internal",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}/download`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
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
    test("Read restricted document with internal permission", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const existing = await orchestrator.createDocumentWithFile({
        access_level: "restricted",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}/download`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        url: expect.any(String),
        expires_in: 3600,
      });
      expect(
        Buffer.from(await (await fetch(responseBody.url)).arrayBuffer()),
      ).toEqual(orchestrator.getTestDocumentBuffer());
    });
    test("Public reader cannot read restricted document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents:public"],
      });
      const existing = await orchestrator.createDocumentWithFile({
        access_level: "restricted",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}/download`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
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
    test("Read public document with internal permission", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const existing = await orchestrator.createDocumentWithFile({
        access_level: "public",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}/download`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        url: expect.any(String),
        expires_in: 3600,
      });
      expect(
        Buffer.from(await (await fetch(responseBody.url)).arrayBuffer()),
      ).toEqual(orchestrator.getTestDocumentBuffer());
    });
    test("Public reader can read public document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents:public"],
      });
      const existing = await orchestrator.createDocumentWithFile({
        access_level: "public",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}/download`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        url: expect.any(String),
        expires_in: 3600,
      });
    });
    test("Reject invalid document ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/documents/invalid/download`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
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
    test("Reject nonexistent document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/documents/00000000-0000-0000-0000-000000000000/download`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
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
    test("Reject deleted document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const existing = await orchestrator.createDocumentWithFile();
      const { user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:documents"],
      });
      await document.softDelete(existing.id, user.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}/download`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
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
    test("Do not fetch or sign external URLs", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const existing = await orchestrator.createDocument({
        external_url: "https://example.com/a.pdf",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}/download`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "O documento não possui arquivo armazenado.",
        action: "Consulte a URL externa ou a localização física do documento.",
        status_code: 404,
      });
    });
    test("Download attachment with title and expiration", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const existing = await orchestrator.createDocumentWithFile({
        title: "Doação",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}/download?attachment=true&expires_in=60`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({ url: expect.any(String), expires_in: 60 });
      const url = new URL(responseBody.url);
      expect(url.searchParams.get("X-Amz-Expires")).toBe("60");
      const downloaded = await fetch(responseBody.url);
      expect(downloaded.headers.get("content-disposition")).toBe(
        "attachment; filename*=UTF-8''Doa%C3%A7%C3%A3o.pdf",
      );
      expect(Buffer.from(await downloaded.arrayBuffer())).toEqual(
        orchestrator.getTestDocumentBuffer(),
      );
    });
    test("Reject invalid expiration", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const existing = await orchestrator.createDocumentWithFile();
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}/download?expires_in=0`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tempo de expiração inválido.",
        action: "Informe um tempo entre 1 e 604800 segundos.",
        status_code: 400,
      });
    });
    test("Reject invalid attachment option", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const existing = await orchestrator.createDocumentWithFile();
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}/download?attachment=invalid`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Opção de download inválida.",
        action: "Informe true ou false para attachment.",
        status_code: 400,
      });
    });
  });
});
