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

describe("GET /api/v1/documents/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access documents", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/00000000-0000-0000-0000-000000000000`,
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
        `${webserver.origin}/api/v1/documents/00000000-0000-0000-0000-000000000000`,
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
      const existing = await orchestrator.createDocument({
        access_level: "internal",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: existing.id,
        title: existing.title,
        document_type: existing.document_type,
        reference_number: existing.reference_number,
        document_date: existing.document_date?.toISOString() ?? null,
        date_description: existing.date_description,
        author_agent_id: existing.author_agent_id,
        external_url: existing.external_url,
        mime_type: existing.mime_type,
        size_bytes: existing.size_bytes,
        description: existing.description,
        storage_key: existing.storage_key,
        checksum_sha256: existing.checksum_sha256,
        physical_location_id: existing.physical_location_id,
        access_level: existing.access_level,
        created_at: existing.created_at.toISOString(),
        updated_at: existing.updated_at.toISOString(),
        deleted_at: existing.deleted_at?.toISOString() ?? null,
        deleted_by: existing.deleted_by,
      });
    });
    test("Public reader cannot read internal document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents:public"],
      });
      const existing = await orchestrator.createDocument({
        access_level: "internal",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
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
      const existing = await orchestrator.createDocument({
        access_level: "restricted",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: existing.id,
        title: existing.title,
        document_type: existing.document_type,
        reference_number: existing.reference_number,
        document_date: existing.document_date?.toISOString() ?? null,
        date_description: existing.date_description,
        author_agent_id: existing.author_agent_id,
        external_url: existing.external_url,
        mime_type: existing.mime_type,
        size_bytes: existing.size_bytes,
        description: existing.description,
        storage_key: existing.storage_key,
        checksum_sha256: existing.checksum_sha256,
        physical_location_id: existing.physical_location_id,
        access_level: existing.access_level,
        created_at: existing.created_at.toISOString(),
        updated_at: existing.updated_at.toISOString(),
        deleted_at: existing.deleted_at?.toISOString() ?? null,
        deleted_by: existing.deleted_by,
      });
    });
    test("Public reader cannot read restricted document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents:public"],
      });
      const existing = await orchestrator.createDocument({
        access_level: "restricted",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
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
      const existing = await orchestrator.createDocument({
        access_level: "public",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: existing.id,
        title: existing.title,
        document_type: existing.document_type,
        reference_number: existing.reference_number,
        document_date: existing.document_date?.toISOString() ?? null,
        date_description: existing.date_description,
        author_agent_id: existing.author_agent_id,
        external_url: existing.external_url,
        mime_type: existing.mime_type,
        size_bytes: existing.size_bytes,
        description: existing.description,
        storage_key: existing.storage_key,
        checksum_sha256: existing.checksum_sha256,
        physical_location_id: existing.physical_location_id,
        access_level: existing.access_level,
        created_at: existing.created_at.toISOString(),
        updated_at: existing.updated_at.toISOString(),
        deleted_at: existing.deleted_at?.toISOString() ?? null,
        deleted_by: existing.deleted_by,
      });
    });
    test("Public reader can read public document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents:public"],
      });
      const existing = await orchestrator.createDocument({
        access_level: "public",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: existing.id,
        title: existing.title,
        document_type: existing.document_type,
        reference_number: existing.reference_number,
        document_date: existing.document_date?.toISOString() ?? null,
        date_description: existing.date_description,
        author_agent_id: existing.author_agent_id,
        external_url: existing.external_url,
        mime_type: existing.mime_type,
        size_bytes: existing.size_bytes,
        description: existing.description,
      });
    });
    test("Reject invalid document ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/documents/invalid`,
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
        `${webserver.origin}/api/v1/documents/00000000-0000-0000-0000-000000000000`,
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
        `${webserver.origin}/api/v1/documents/${existing.id}`,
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
  });
});
