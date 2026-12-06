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

describe("PATCH /api/v1/documents/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access documents", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/00000000-0000-0000-0000-000000000000`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: "Updated" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:documents".',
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
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Updated" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:documents".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Update only provided metadata and preserve file details", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:documents"],
      });
      const existing = await orchestrator.createDocumentWithFile();
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: "Novo título",
            access_level: "public",
            storage_key: "media/stolen.pdf",
            checksum_sha256: "forged",
            deleted_by: "00000000-0000-0000-0000-000000000000",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: existing.id,
        title: "Novo título",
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
        access_level: "public",
        created_at: existing.created_at.toISOString(),
        updated_at: expect.any(String),
        deleted_at: existing.deleted_at?.toISOString() ?? null,
        deleted_by: existing.deleted_by,
      });
    });
    test("Clear optional fields explicitly", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:documents"],
      });
      const existing = await orchestrator.createDocument({
        reference_number: "ABC",
        document_date: "2024-01-01",
        date_description: "Data",
        description: "Descrição",
        external_url: "https://example.com/a.pdf",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            reference_number: null,
            document_date: null,
            date_description: null,
            description: null,
            external_url: null,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: existing.id,
        title: existing.title,
        document_type: existing.document_type,
        reference_number: null,
        document_date: null,
        date_description: null,
        author_agent_id: existing.author_agent_id,
        external_url: null,
        mime_type: existing.mime_type,
        size_bytes: existing.size_bytes,
        description: null,
        storage_key: existing.storage_key,
        checksum_sha256: existing.checksum_sha256,
        physical_location_id: existing.physical_location_id,
        access_level: existing.access_level,
        created_at: existing.created_at.toISOString(),
        updated_at: expect.any(String),
        deleted_at: existing.deleted_at?.toISOString() ?? null,
        deleted_by: existing.deleted_by,
      });
    });
    test("Reject empty update", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:documents"],
      });
      const existing = await orchestrator.createDocumentWithFile();
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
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
    test("Reject only technical fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:documents"],
      });
      const existing = await orchestrator.createDocumentWithFile();
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ storage_key: "other/file.pdf" }),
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
    test("Reject null title", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:documents"],
      });
      const existing = await orchestrator.createDocumentWithFile();
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: null }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo title é inválido.",
        action: "Informe um texto entre 1 e 255 caracteres.",
        status_code: 400,
      });
    });
    test("Reject invalid access level", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:documents"],
      });
      const existing = await orchestrator.createDocumentWithFile();
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ access_level: "private" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nível de acesso inválido.",
        action: "Informe internal, restricted ou public.",
        status_code: 400,
      });
    });
    test("Reject file plus external URL", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:documents"],
      });
      const existing = await orchestrator.createDocumentWithFile();
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ external_url: "https://example.com/a.pdf" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          "Documento não pode possuir arquivo e URL externa ao mesmo tempo.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
    });
    test("Read permission does not grant update access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const existing = await orchestrator.createDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Forbidden" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:documents".',
        status_code: 403,
      });
    });
    test("Reject updates to deleted documents", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:documents"],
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
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Updated" }),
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
    test("Update document references and descriptive metadata", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:documents"],
      });
      const existing = await orchestrator.createDocument();
      const author = await orchestrator.createAnAgent();
      const location = await orchestrator.createALocation();
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            document_type: "inventory",
            reference_number: "INV-01",
            document_date: "2024-02-29T00:00:00.000Z",
            date_description: "Data exata",
            author_agent_id: author.id,
            physical_location_id: location.id,
            description: "Inventário",
            external_url: "https://example.com/inventory.pdf",
            access_level: "restricted",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: existing.id,
        title: existing.title,
        document_type: "inventory",
        reference_number: "INV-01",
        document_date: "2024-02-29T00:00:00.000Z",
        date_description: "Data exata",
        author_agent_id: author.id,
        external_url: "https://example.com/inventory.pdf",
        mime_type: existing.mime_type,
        size_bytes: existing.size_bytes,
        description: "Inventário",
        storage_key: existing.storage_key,
        checksum_sha256: existing.checksum_sha256,
        physical_location_id: location.id,
        access_level: "restricted",
        created_at: existing.created_at.toISOString(),
        updated_at: expect.any(String),
        deleted_at: existing.deleted_at?.toISOString() ?? null,
        deleted_by: existing.deleted_by,
      });
    });
    test("Clear author and physical location explicitly", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:documents"],
      });
      const author = await orchestrator.createAnAgent();
      const location = await orchestrator.createALocation();
      const existing = await orchestrator.createDocument({
        author_agent_id: author.id,
        physical_location_id: location.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            author_agent_id: null,
            physical_location_id: null,
          }),
        },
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
        author_agent_id: null,
        external_url: existing.external_url,
        mime_type: existing.mime_type,
        size_bytes: existing.size_bytes,
        description: existing.description,
        storage_key: existing.storage_key,
        checksum_sha256: existing.checksum_sha256,
        physical_location_id: null,
        access_level: existing.access_level,
        created_at: existing.created_at.toISOString(),
        updated_at: expect.any(String),
        deleted_at: existing.deleted_at?.toISOString() ?? null,
        deleted_by: existing.deleted_by,
      });
    });
  });
});
