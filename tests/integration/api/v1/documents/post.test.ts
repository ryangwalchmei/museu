import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import storage from "infra/storage";
import webserver from "infra/webserver";
import { createHash } from "node:crypto";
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

describe("POST /api/v1/documents", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access documents", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: "Termo", document_type: "donation" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:documents".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access documents", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "Termo", document_type: "donation" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:documents".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Create a catalog record with internal access by default", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Termo de doação",
          document_type: "donation",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        title: "Termo de doação",
        document_type: "donation",
        reference_number: null,
        document_date: null,
        date_description: null,
        author_agent_id: null,
        external_url: null,
        mime_type: null,
        size_bytes: null,
        description: null,
        storage_key: null,
        checksum_sha256: null,
        physical_location_id: null,
        access_level: "internal",
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });
    test("Create an external document with all metadata", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });
      const author = await orchestrator.createAnAgent();
      const location = await orchestrator.createALocation();
      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "  Termo de doação  ",
          document_type: "donation",
          reference_number: " DOC-01 ",
          document_date: "2024-01-02T03:04:05.000Z",
          date_description: "Data conhecida",
          author_agent_id: author.id,
          external_url: "https://example.com/termo.pdf",
          physical_location_id: location.id,
          description: "Documento histórico",
          access_level: "restricted",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        title: "Termo de doação",
        document_type: "donation",
        reference_number: "DOC-01",
        document_date: "2024-01-02T03:04:05.000Z",
        date_description: "Data conhecida",
        author_agent_id: author.id,
        external_url: "https://example.com/termo.pdf",
        mime_type: null,
        size_bytes: null,
        description: "Documento histórico",
        storage_key: null,
        checksum_sha256: null,
        physical_location_id: location.id,
        access_level: "restricted",
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });
    test("Upload PDF and calculate technical metadata from actual bytes", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createDocumentFormData({
          access_level: "public",
          storage_key: "media/stolen.pdf",
          mime_type: "text/html",
          checksum_sha256: "forged",
          size_bytes: "1",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        title: "Termo de doação",
        document_type: "donation",
        reference_number: null,
        document_date: null,
        date_description: null,
        author_agent_id: null,
        external_url: null,
        mime_type: "application/pdf",
        size_bytes: String(orchestrator.getTestDocumentBuffer().length),
        description: null,
        storage_key: expect.stringMatching(/^documents\/[0-9a-f-]{36}\.pdf$/),
        checksum_sha256: createHash("sha256")
          .update(orchestrator.getTestDocumentBuffer())
          .digest("hex"),
        physical_location_id: null,
        access_level: "public",
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
      expect(
        Buffer.from(await storage.download(responseBody.storage_key)),
      ).toEqual(orchestrator.getTestDocumentBuffer());
    });
    test("Create a physical document using multipart without a file", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createDocumentFormData({}, false),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        title: "Termo de doação",
        document_type: "donation",
        reference_number: null,
        document_date: null,
        date_description: null,
        author_agent_id: null,
        external_url: null,
        mime_type: null,
        size_bytes: null,
        description: null,
        storage_key: null,
        checksum_sha256: null,
        physical_location_id: null,
        access_level: "internal",
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });
    test("Ignore client storage keys and audit fields in JSON", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Termo de doação",
          document_type: "donation",
          storage_key: "media/stolen.pdf",
          mime_type: "application/pdf",
          size_bytes: 123,
          checksum_sha256: "a".repeat(64),
          deleted_at: "2024-01-01",
          deleted_by: "00000000-0000-0000-0000-000000000000",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        title: "Termo de doação",
        document_type: "donation",
        reference_number: null,
        document_date: null,
        date_description: null,
        author_agent_id: null,
        external_url: null,
        mime_type: null,
        size_bytes: null,
        description: null,
        storage_key: null,
        checksum_sha256: null,
        physical_location_id: null,
        access_level: "internal",
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });
    test("Reject missing title", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ document_type: "donation" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo title é inválido.",
        action: "Informe um texto entre 1 e 255 caracteres.",
        status_code: 400,
      });
    });
    test("Reject blank title", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "  ", document_type: "donation" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo title é inválido.",
        action: "Informe um texto entre 1 e 255 caracteres.",
        status_code: 400,
      });
    });
    test("Reject long title", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "a".repeat(256),
          document_type: "donation",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo title é inválido.",
        action: "Informe um texto entre 1 e 255 caracteres.",
        status_code: 400,
      });
    });
    test("Reject missing document type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "Termo" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo document_type é inválido.",
        action: "Informe um texto entre 1 e 255 caracteres.",
        status_code: 400,
      });
    });
    test('Reject invalid reference_number "a".repeat(101)', async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Termo",
          document_type: "donation",
          reference_number: "a".repeat(101),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo reference_number é inválido.",
        action: "Informe um texto entre 1 e 100 caracteres.",
        status_code: 400,
      });
    });
    test("Reject invalid description 123", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Termo",
          document_type: "donation",
          description: 123,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo description é inválido.",
        action: "Informe um texto entre 1 e 2000 caracteres.",
        status_code: 400,
      });
    });
    test('Reject invalid document_date "invalid"', async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Termo",
          document_type: "donation",
          document_date: "invalid",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Data do documento inválida.",
        action: "Informe uma data ISO 8601 válida.",
        status_code: 400,
      });
    });
    test('Reject invalid access_level "private"', async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Termo",
          document_type: "donation",
          access_level: "private",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nível de acesso inválido.",
        action: "Informe internal, restricted ou public.",
        status_code: 400,
      });
    });
    test("Reject invalid access_level null", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Termo",
          document_type: "donation",
          access_level: null,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nível de acesso inválido.",
        action: "Informe internal, restricted ou public.",
        status_code: 400,
      });
    });
    test('Reject invalid author_agent_id "invalid"', async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Termo",
          document_type: "donation",
          author_agent_id: "invalid",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo author_agent_id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });
    test('Reject invalid author_agent_id "00000000-0000-0000-0000-000000000000"', async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Termo",
          document_type: "donation",
          author_agent_id: "00000000-0000-0000-0000-000000000000",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O agente autor informado não existe.",
        action: "Informe um agente válido.",
        status_code: 400,
      });
    });
    test('Reject invalid physical_location_id "00000000-0000-0000-0000-000000000000"', async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Termo",
          document_type: "donation",
          physical_location_id: "00000000-0000-0000-0000-000000000000",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "A localização física informada não existe ou está inativa.",
        action: "Informe uma localização ativa.",
        status_code: 400,
      });
    });
    test('Reject invalid external_url "javascript:alert(1)"', async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Termo",
          document_type: "donation",
          external_url: "javascript:alert(1)",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "URL externa inválida.",
        action: "Informe uma URL HTTP ou HTTPS sem credenciais.",
        status_code: 400,
      });
    });
    test('Reject invalid external_url "https://user:secret@example.com/a"', async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Termo",
          document_type: "donation",
          external_url: "https://user:secret@example.com/a",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "URL externa inválida.",
        action: "Informe uma URL HTTP ou HTTPS sem credenciais.",
        status_code: 400,
      });
    });
    test("Reject inactive physical location", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });
      const location = await orchestrator.createALocation({ is_active: false });
      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Termo",
          document_type: "donation",
          physical_location_id: location.id,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "A localização física informada não existe ou está inativa.",
        action: "Informe uma localização ativa.",
        status_code: 400,
      });
    });
    test("Reject malformed JSON", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: "{",
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "JSON inválido.",
        action: "Envie um objeto JSON válido.",
        status_code: 400,
      });
    });
    test("Reject oversized JSON", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "a".repeat(65536) }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Dados do documento excedem o limite de 64 KB.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
    });
    test("Reject unsupported file even with PDF filename", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });
      const form = orchestrator.createDocumentFormData({}, false);
      form.append(
        "file",
        new Blob(["not a PDF"], { type: "application/pdf" }),
        "fake.pdf",
      );
      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: form,
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Formato de documento não suportado.",
        action:
          "Envie PDF, JPEG, PNG, TIFF, WebP, DOCX, XLSX, PPTX, ODT, ODS ou ODP.",
        status_code: 400,
      });
    });
    test("Reject duplicate metadata fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });
      const form = orchestrator.createDocumentFormData();
      form.append("title", "Outro");
      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: form,
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo title deve ser enviado uma única vez.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
    });
    test("Remove uploaded file when metadata validation fails", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });
      const before = await storage.listObjects("documents/");
      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createDocumentFormData({
          external_url: "https://example.com/file.pdf",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          "Documento não pode possuir arquivo e URL externa ao mesmo tempo.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
      expect(await storage.listObjects("documents/")).toEqual(before);
    });
    test("Reject impossible calendar date", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Termo",
          document_type: "donation",
          document_date: "2024-02-30",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Data do documento inválida.",
        action: "Informe uma data ISO 8601 válida.",
        status_code: 400,
      });
    });
    test("Reject an empty uploaded file", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });
      const form = orchestrator.createDocumentFormData({}, false);
      form.append("file", new Blob([]), "empty.pdf");
      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: form,
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Upload inválido.",
        action: "Verifique o arquivo e os dados enviados.",
        status_code: 400,
      });
    });
    test("Reject an unexpected file field", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });
      const form = orchestrator.createDocumentFormData({}, false);
      form.append(
        "attachment",
        new Blob([new Uint8Array(orchestrator.getTestDocumentBuffer())]),
        "file.pdf",
      );
      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: form,
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Envie um único arquivo no campo file.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
    });
    test("Reject more than one file", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });
      const form = orchestrator.createDocumentFormData();
      form.append(
        "file",
        new Blob([new Uint8Array(orchestrator.getTestDocumentBuffer())]),
        "extra.pdf",
      );
      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: form,
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Upload inválido.",
        action: "Verifique o arquivo e os dados enviados.",
        status_code: 400,
      });
    });
    test("Reject unsupported content type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:documents"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/documents`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "text/plain",
        },
        body: "data",
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Formato de requisição inválido.",
        action: "Envie application/json ou multipart/form-data.",
        status_code: 400,
      });
    });
  });
});
