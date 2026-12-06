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

describe("GET /api/v1/documents", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access documents", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "GET",
        headers: {},
      });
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

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "GET",
        headers: { Cookie: `session_id=${session.token}` },
      });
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
    test("List documents with no query string", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "GET",
        headers: { Cookie: `session_id=${session.token}` },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([]);
    });
    test("Read all access levels and filter by literal title", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const first = await orchestrator.createDocument({
        title: "List test public",
        access_level: "public",
      });
      const second = await orchestrator.createDocument({
        title: "List test internal",
      });
      const third = await orchestrator.createDocument({
        title: "List test restricted",
        access_level: "restricted",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents?search=List%20test`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([
        {
          id: third.id,
          title: third.title,
          document_type: third.document_type,
          reference_number: third.reference_number,
          document_date: third.document_date?.toISOString() ?? null,
          date_description: third.date_description,
          author_agent_id: third.author_agent_id,
          external_url: third.external_url,
          mime_type: third.mime_type,
          size_bytes: third.size_bytes,
          description: third.description,
          storage_key: third.storage_key,
          checksum_sha256: third.checksum_sha256,
          physical_location_id: third.physical_location_id,
          access_level: third.access_level,
          created_at: third.created_at.toISOString(),
          updated_at: third.updated_at.toISOString(),
          deleted_at: third.deleted_at?.toISOString() ?? null,
          deleted_by: third.deleted_by,
        },
        {
          id: second.id,
          title: second.title,
          document_type: second.document_type,
          reference_number: second.reference_number,
          document_date: second.document_date?.toISOString() ?? null,
          date_description: second.date_description,
          author_agent_id: second.author_agent_id,
          external_url: second.external_url,
          mime_type: second.mime_type,
          size_bytes: second.size_bytes,
          description: second.description,
          storage_key: second.storage_key,
          checksum_sha256: second.checksum_sha256,
          physical_location_id: second.physical_location_id,
          access_level: second.access_level,
          created_at: second.created_at.toISOString(),
          updated_at: second.updated_at.toISOString(),
          deleted_at: second.deleted_at?.toISOString() ?? null,
          deleted_by: second.deleted_by,
        },
        {
          id: first.id,
          title: first.title,
          document_type: first.document_type,
          reference_number: first.reference_number,
          document_date: first.document_date?.toISOString() ?? null,
          date_description: first.date_description,
          author_agent_id: first.author_agent_id,
          external_url: first.external_url,
          mime_type: first.mime_type,
          size_bytes: first.size_bytes,
          description: first.description,
          storage_key: first.storage_key,
          checksum_sha256: first.checksum_sha256,
          physical_location_id: first.physical_location_id,
          access_level: first.access_level,
          created_at: first.created_at.toISOString(),
          updated_at: first.updated_at.toISOString(),
          deleted_at: first.deleted_at?.toISOString() ?? null,
          deleted_by: first.deleted_by,
        },
      ]);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });
    test("Public reader cannot override access filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents:public"],
      });
      await orchestrator.createDocument({ title: "Public test internal" });
      await orchestrator.createDocument({
        title: "Public test restricted",
        access_level: "restricted",
      });
      const existing = await orchestrator.createDocument({
        title: "Public test visible",
        access_level: "public",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents?access_level=restricted&search=Public%20test`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([
        {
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
        },
      ]);
    });
    test("Filter by document type and access level", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const existing = await orchestrator.createDocument({
        document_type: "inventory",
        access_level: "restricted",
      });
      await orchestrator.createDocument({
        document_type: "inventory",
        access_level: "public",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents?document_type=inventory&access_level=restricted`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([
        {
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
        },
      ]);
    });
    test("Search by reference number case insensitively", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const existing = await orchestrator.createDocument({
        reference_number: "REF-987",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents?search=ref-987`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([
        {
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
        },
      ]);
    });
    test("Exclude deleted documents", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });
      const existing = await orchestrator.createDocument({
        title: "Deleted list",
      });
      const { user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:documents"],
      });
      await document.softDelete(existing.id, user.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/documents?search=Deleted%20list`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([]);
    });
    test("Reject repeated search", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/documents?search=a&search=b`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Filtro de pesquisa inválido.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
    });
    test("Reject invalid access level", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/documents?access_level=private`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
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
    test("Reject repeated document type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:documents"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/documents?document_type=a&document_type=b`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo document_type é inválido.",
        action: "Informe um texto entre 1 e 255 caracteres.",
        status_code: 400,
      });
    });
  });
});
