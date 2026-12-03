import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import storage from "infra/storage";
import webserver from "infra/webserver";
import media from "models/core/media";
import { createHash, randomUUID } from "node:crypto";
import orchestrator from "tests/orchestrator";

let canCleanStorage = false;

beforeAll(async () => {
  canCleanStorage = true;
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  await orchestrator.deleteAllStorageObjects();
});

afterAll(async () => {
  if (canCleanStorage) {
    await orchestrator.deleteAllStorageObjects();
  }
});

describe("POST /api/v1/media", () => {
  describe("Anonymous user", () => {
    test("Should not be able to create media", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        body: orchestrator.createMediaFormData({
          publication_allowed: "false",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:media".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to create media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createMediaFormData({
          publication_allowed: "false",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:media".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Create an image with all metadata", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const creator = await orchestrator.createAnAgent();

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createMediaFormData({
          creator_agent_id: creator.id,
          captured_at: "2024-01-02T03:04:05.000Z",
          credit_line: "Museu Flora",
          rights_statement: "Uso autorizado",
          license_uri: "https://example.com/license",
          publication_allowed: "true",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(201);

      expect(responseBody).toEqual({
        id: expect.any(String),
        storage_key: expect.stringMatching(/^media\/[0-9a-f-]{36}\.png$/),
        original_filename: "fotografia.png",
        media_type: "image",
        mime_type: "image/png",
        size_bytes: String(orchestrator.getTestImageBuffer().length),
        checksum_sha256: createHash("sha256")
          .update(orchestrator.getTestImageBuffer())
          .digest("hex"),
        width_px: 1,
        height_px: 1,
        duration_seconds: null,
        creator_agent_id: creator.id,
        captured_at: "2024-01-02T03:04:05.000Z",
        credit_line: "Museu Flora",
        rights_statement: "Uso autorizado",
        license_uri: "https://example.com/license",
        publication_allowed: true,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
      });
      const persisted = await media.findOneById(responseBody.id);

      expect(responseBody).toEqual({
        id: persisted.id,
        storage_key: persisted.storage_key,
        original_filename: persisted.original_filename,
        media_type: persisted.media_type,
        mime_type: persisted.mime_type,
        size_bytes: persisted.size_bytes,
        checksum_sha256: persisted.checksum_sha256,
        width_px: persisted.width_px,
        height_px: persisted.height_px,
        duration_seconds: persisted.duration_seconds,
        creator_agent_id: persisted.creator_agent_id,
        captured_at: persisted.captured_at?.toISOString() ?? null,
        credit_line: persisted.credit_line,
        rights_statement: persisted.rights_statement,
        license_uri: persisted.license_uri,
        publication_allowed: persisted.publication_allowed,
        created_at: persisted.created_at?.toISOString() ?? null,
        updated_at: persisted.updated_at?.toISOString() ?? null,
        deleted_at: persisted.deleted_at?.toISOString() ?? null,
      });
      expect(
        Buffer.from(await storage.download(responseBody.storage_key)),
      ).toEqual(orchestrator.getTestImageBuffer());
    });

    test("Create a private image with default optional metadata", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createMediaFormData({
          publication_allowed: "false",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(201);

      expect(responseBody).toEqual({
        id: expect.any(String),
        storage_key: expect.stringMatching(/^media\/[0-9a-f-]{36}\.png$/),
        original_filename: "fotografia.png",
        media_type: "image",
        mime_type: "image/png",
        size_bytes: String(orchestrator.getTestImageBuffer().length),
        checksum_sha256: createHash("sha256")
          .update(orchestrator.getTestImageBuffer())
          .digest("hex"),
        width_px: 1,
        height_px: 1,
        duration_seconds: null,
        creator_agent_id: null,
        captured_at: null,
        credit_line: null,
        rights_statement: null,
        license_uri: null,
        publication_allowed: false,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
      });
      const persisted = await media.findOneById(responseBody.id);

      expect(responseBody).toEqual({
        id: persisted.id,
        storage_key: persisted.storage_key,
        original_filename: persisted.original_filename,
        media_type: persisted.media_type,
        mime_type: persisted.mime_type,
        size_bytes: persisted.size_bytes,
        checksum_sha256: persisted.checksum_sha256,
        width_px: persisted.width_px,
        height_px: persisted.height_px,
        duration_seconds: persisted.duration_seconds,
        creator_agent_id: persisted.creator_agent_id,
        captured_at: persisted.captured_at?.toISOString() ?? null,
        credit_line: persisted.credit_line,
        rights_statement: persisted.rights_statement,
        license_uri: persisted.license_uri,
        publication_allowed: persisted.publication_allowed,
        created_at: persisted.created_at?.toISOString() ?? null,
        updated_at: persisted.updated_at?.toISOString() ?? null,
        deleted_at: persisted.deleted_at?.toISOString() ?? null,
      });
      expect(
        Buffer.from(await storage.download(responseBody.storage_key)),
      ).toEqual(orchestrator.getTestImageBuffer());
    });

    test("Default publication permission to false when omitted", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createMediaFormData({ credit_line: "Museu Flora" }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(201);

      expect(responseBody).toEqual({
        id: expect.any(String),
        storage_key: expect.stringMatching(/^media\/[0-9a-f-]{36}\.png$/),
        original_filename: "fotografia.png",
        media_type: "image",
        mime_type: "image/png",
        size_bytes: String(orchestrator.getTestImageBuffer().length),
        checksum_sha256: createHash("sha256")
          .update(orchestrator.getTestImageBuffer())
          .digest("hex"),
        width_px: 1,
        height_px: 1,
        duration_seconds: null,
        creator_agent_id: null,
        captured_at: null,
        credit_line: "Museu Flora",
        rights_statement: null,
        license_uri: null,
        publication_allowed: false,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
      });
      const persisted = await media.findOneById(responseBody.id);

      expect(responseBody).toEqual({
        id: persisted.id,
        storage_key: persisted.storage_key,
        original_filename: persisted.original_filename,
        media_type: persisted.media_type,
        mime_type: persisted.mime_type,
        size_bytes: persisted.size_bytes,
        checksum_sha256: persisted.checksum_sha256,
        width_px: persisted.width_px,
        height_px: persisted.height_px,
        duration_seconds: persisted.duration_seconds,
        creator_agent_id: persisted.creator_agent_id,
        captured_at: persisted.captured_at?.toISOString() ?? null,
        credit_line: persisted.credit_line,
        rights_statement: persisted.rights_statement,
        license_uri: persisted.license_uri,
        publication_allowed: persisted.publication_allowed,
        created_at: persisted.created_at?.toISOString() ?? null,
        updated_at: persisted.updated_at?.toISOString() ?? null,
        deleted_at: persisted.deleted_at?.toISOString() ?? null,
      });
      expect(
        Buffer.from(await storage.download(responseBody.storage_key)),
      ).toEqual(orchestrator.getTestImageBuffer());
    });

    test("Trim optional metadata and normalize empty metadata to null", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createMediaFormData({
          credit_line: "  Museu Flora  ",
          rights_statement: "   ",
          license_uri: "",
          creator_agent_id: "",
          captured_at: "",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(201);

      expect(responseBody).toEqual({
        id: expect.any(String),
        storage_key: expect.stringMatching(/^media\/[0-9a-f-]{36}\.png$/),
        original_filename: "fotografia.png",
        media_type: "image",
        mime_type: "image/png",
        size_bytes: String(orchestrator.getTestImageBuffer().length),
        checksum_sha256: createHash("sha256")
          .update(orchestrator.getTestImageBuffer())
          .digest("hex"),
        width_px: 1,
        height_px: 1,
        duration_seconds: null,
        creator_agent_id: null,
        captured_at: null,
        credit_line: "Museu Flora",
        rights_statement: null,
        license_uri: null,
        publication_allowed: false,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
      });
      const persisted = await media.findOneById(responseBody.id);

      expect(responseBody).toEqual({
        id: persisted.id,
        storage_key: persisted.storage_key,
        original_filename: persisted.original_filename,
        media_type: persisted.media_type,
        mime_type: persisted.mime_type,
        size_bytes: persisted.size_bytes,
        checksum_sha256: persisted.checksum_sha256,
        width_px: persisted.width_px,
        height_px: persisted.height_px,
        duration_seconds: persisted.duration_seconds,
        creator_agent_id: persisted.creator_agent_id,
        captured_at: persisted.captured_at?.toISOString() ?? null,
        credit_line: persisted.credit_line,
        rights_statement: persisted.rights_statement,
        license_uri: persisted.license_uri,
        publication_allowed: persisted.publication_allowed,
        created_at: persisted.created_at?.toISOString() ?? null,
        updated_at: persisted.updated_at?.toISOString() ?? null,
        deleted_at: persisted.deleted_at?.toISOString() ?? null,
      });
      expect(
        Buffer.from(await storage.download(responseBody.storage_key)),
      ).toEqual(orchestrator.getTestImageBuffer());
    });

    test("Ignore protected fields and derive file metadata from the uploaded bytes", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const forgedId = randomUUID();

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createMediaFormData({
          publication_allowed: "false",
          id: forgedId,
          storage_key: "forged/key",
          original_filename: "forged.exe",
          media_type: "video",
          mime_type: "video/mp4",
          size_bytes: "9999",
          checksum_sha256: "0".repeat(64),
          width_px: "99",
          height_px: "99",
          duration_seconds: "99",
          created_at: "2000-01-01",
          updated_at: "2000-01-01",
          deleted_at: "2000-01-01",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(201);

      expect(responseBody).toEqual({
        id: expect.any(String),
        storage_key: expect.stringMatching(/^media\/[0-9a-f-]{36}\.png$/),
        original_filename: "fotografia.png",
        media_type: "image",
        mime_type: "image/png",
        size_bytes: String(orchestrator.getTestImageBuffer().length),
        checksum_sha256: createHash("sha256")
          .update(orchestrator.getTestImageBuffer())
          .digest("hex"),
        width_px: 1,
        height_px: 1,
        duration_seconds: null,
        creator_agent_id: null,
        captured_at: null,
        credit_line: null,
        rights_statement: null,
        license_uri: null,
        publication_allowed: false,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
      });
      const persisted = await media.findOneById(responseBody.id);

      expect(responseBody).toEqual({
        id: persisted.id,
        storage_key: persisted.storage_key,
        original_filename: persisted.original_filename,
        media_type: persisted.media_type,
        mime_type: persisted.mime_type,
        size_bytes: persisted.size_bytes,
        checksum_sha256: persisted.checksum_sha256,
        width_px: persisted.width_px,
        height_px: persisted.height_px,
        duration_seconds: persisted.duration_seconds,
        creator_agent_id: persisted.creator_agent_id,
        captured_at: persisted.captured_at?.toISOString() ?? null,
        credit_line: persisted.credit_line,
        rights_statement: persisted.rights_statement,
        license_uri: persisted.license_uri,
        publication_allowed: persisted.publication_allowed,
        created_at: persisted.created_at?.toISOString() ?? null,
        updated_at: persisted.updated_at?.toISOString() ?? null,
        deleted_at: persisted.deleted_at?.toISOString() ?? null,
      });
      expect(
        Buffer.from(await storage.download(responseBody.storage_key)),
      ).toEqual(orchestrator.getTestImageBuffer());
      expect(responseBody.id).not.toBe(forgedId);
    });

    test("Detect PNG content independently of the claimed MIME type and extension", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const formData = orchestrator.createMediaFormData(
        { publication_allowed: "false" },
        false,
      );
      formData.append(
        "file",
        new Blob([new Uint8Array(orchestrator.getTestImageBuffer())], {
          type: "video/mp4",
        }),
        "fotografia.bin",
      );

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: formData,
      });

      const responseBody = await response.json();

      expect(response.status).toBe(201);

      expect(responseBody).toEqual({
        id: expect.any(String),
        storage_key: expect.stringMatching(/^media\/[0-9a-f-]{36}\.png$/),
        original_filename: "fotografia.bin",
        media_type: "image",
        mime_type: "image/png",
        size_bytes: String(orchestrator.getTestImageBuffer().length),
        checksum_sha256: createHash("sha256")
          .update(orchestrator.getTestImageBuffer())
          .digest("hex"),
        width_px: 1,
        height_px: 1,
        duration_seconds: null,
        creator_agent_id: null,
        captured_at: null,
        credit_line: null,
        rights_statement: null,
        license_uri: null,
        publication_allowed: false,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
      });
      const persisted = await media.findOneById(responseBody.id);

      expect(responseBody).toEqual({
        id: persisted.id,
        storage_key: persisted.storage_key,
        original_filename: persisted.original_filename,
        media_type: persisted.media_type,
        mime_type: persisted.mime_type,
        size_bytes: persisted.size_bytes,
        checksum_sha256: persisted.checksum_sha256,
        width_px: persisted.width_px,
        height_px: persisted.height_px,
        duration_seconds: persisted.duration_seconds,
        creator_agent_id: persisted.creator_agent_id,
        captured_at: persisted.captured_at?.toISOString() ?? null,
        credit_line: persisted.credit_line,
        rights_statement: persisted.rights_statement,
        license_uri: persisted.license_uri,
        publication_allowed: persisted.publication_allowed,
        created_at: persisted.created_at?.toISOString() ?? null,
        updated_at: persisted.updated_at?.toISOString() ?? null,
        deleted_at: persisted.deleted_at?.toISOString() ?? null,
      });
      expect(
        Buffer.from(await storage.download(responseBody.storage_key)),
      ).toEqual(orchestrator.getTestImageBuffer());
    });

    test("Reject an upload without a file", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const objectsBefore = (await storage.listObjects())
        .map((object) => object.Key)
        .sort();

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createMediaFormData(
          { publication_allowed: "false" },
          false,
        ),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Envie um único arquivo no campo file.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
      expect(
        (await storage.listObjects()).map((object) => object.Key).sort(),
      ).toEqual(objectsBefore);
    });

    test("Reject a file under the wrong multipart field", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const objectsBefore = (await storage.listObjects())
        .map((object) => object.Key)
        .sort();
      const formData = orchestrator.createMediaFormData({
        publication_allowed: "false",
      });
      const file = formData.get("file") as File;
      formData.delete("file");
      formData.append("image", file);

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: formData,
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Envie um único arquivo no campo file.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
      expect(
        (await storage.listObjects()).map((object) => object.Key).sort(),
      ).toEqual(objectsBefore);
    });

    test("Reject multiple files", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const objectsBefore = (await storage.listObjects())
        .map((object) => object.Key)
        .sort();
      const formData = orchestrator.createMediaFormData({
        publication_allowed: "false",
      });
      formData.append(
        "file",
        new Blob([new Uint8Array(orchestrator.getTestImageBuffer())], {
          type: "image/png",
        }),
        "second.png",
      );

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: formData,
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Upload inválido.",
        action: "Verifique o arquivo e os dados enviados.",
        status_code: 400,
      });
      expect(
        (await storage.listObjects()).map((object) => object.Key).sort(),
      ).toEqual(objectsBefore);
    });

    test("Reject an empty file", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const objectsBefore = (await storage.listObjects())
        .map((object) => object.Key)
        .sort();
      const formData = orchestrator.createMediaFormData(
        { publication_allowed: "false" },
        false,
      );
      formData.append("file", new Blob([], { type: "image/png" }), "empty.png");

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: formData,
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Upload inválido.",
        action: "Verifique o arquivo e os dados enviados.",
        status_code: 400,
      });
      expect(
        (await storage.listObjects()).map((object) => object.Key).sort(),
      ).toEqual(objectsBefore);
    });

    test("Reject an unrecognized file format", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const objectsBefore = (await storage.listObjects())
        .map((object) => object.Key)
        .sort();
      const formData = orchestrator.createMediaFormData(
        { publication_allowed: "false" },
        false,
      );
      formData.append(
        "file",
        new Blob(["This is not an image"], { type: "image/png" }),
        "fake.png",
      );

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: formData,
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Não foi possível identificar o formato do arquivo.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
      expect(
        (await storage.listObjects()).map((object) => object.Key).sort(),
      ).toEqual(objectsBefore);
    });

    test("Reject a recognized non-media format", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const objectsBefore = (await storage.listObjects())
        .map((object) => object.Key)
        .sort();
      const formData = orchestrator.createMediaFormData(
        { publication_allowed: "false" },
        false,
      );
      formData.append(
        "file",
        new Blob(["%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF"], {
          type: "application/pdf",
        }),
        "document.pdf",
      );

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: formData,
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tipo de mídia não suportado.",
        action: "Envie uma imagem, áudio ou vídeo.",
        status_code: 400,
      });
      expect(
        (await storage.listObjects()).map((object) => object.Key).sort(),
      ).toEqual(objectsBefore);
    });

    test("Reject duplicate metadata fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const objectsBefore = (await storage.listObjects())
        .map((object) => object.Key)
        .sort();
      const formData = orchestrator.createMediaFormData({
        credit_line: "First",
      });
      formData.append("credit_line", "Second");

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: formData,
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo credit_line deve ser enviado uma única vez.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
      expect(
        (await storage.listObjects()).map((object) => object.Key).sort(),
      ).toEqual(objectsBefore);
    });

    test("Reject upload without metadata under the current input validation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const objectsBefore = (await storage.listObjects())
        .map((object) => object.Key)
        .sort();

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createMediaFormData(),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nenhum dado foi enviado para atualização.",
        action: "Preencha os campos requeridos e tente novamente.",
        status_code: 400,
      });
      expect(
        (await storage.listObjects()).map((object) => object.Key).sort(),
      ).toEqual(objectsBefore);
    });

    test("Reject invalid publication permission", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const objectsBefore = (await storage.listObjects())
        .map((object) => object.Key)
        .sort();

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createMediaFormData({ publication_allowed: "yes" }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Permissão de publicação inválida.",
        action: "É necessário informar se a publicação é permitida ou não.",
        status_code: 400,
      });
      expect(
        (await storage.listObjects()).map((object) => object.Key).sort(),
      ).toEqual(objectsBefore);
    });

    test("Reject empty publication permission", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const objectsBefore = (await storage.listObjects())
        .map((object) => object.Key)
        .sort();

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createMediaFormData({ publication_allowed: "" }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Permissão de publicação inválida.",
        action: "É necessário informar se a publicação é permitida ou não.",
        status_code: 400,
      });
      expect(
        (await storage.listObjects()).map((object) => object.Key).sort(),
      ).toEqual(objectsBefore);
    });

    test("Reject an invalid capture date and remove the uploaded object", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const objectsBefore = (await storage.listObjects())
        .map((object) => object.Key)
        .sort();

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createMediaFormData({ captured_at: "invalid-date" }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Data de produção da mídia inválida.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
      expect(
        (await storage.listObjects()).map((object) => object.Key).sort(),
      ).toEqual(objectsBefore);
    });

    test("Reject an invalid creator ID and remove the uploaded object", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const objectsBefore = (await storage.listObjects())
        .map((object) => object.Key)
        .sort();

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createMediaFormData({
          creator_agent_id: "invalid-id",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "ID do agente criador inválido.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
      expect(
        (await storage.listObjects()).map((object) => object.Key).sort(),
      ).toEqual(objectsBefore);
    });

    test("Reject a nonexistent creator and remove the uploaded object", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:media"],
      });
      const objectsBefore = (await storage.listObjects())
        .map((object) => object.Key)
        .sort();

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "POST",
        headers: { Cookie: `session_id=${session.token}` },
        body: orchestrator.createMediaFormData({
          creator_agent_id: randomUUID(),
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O agente criador informado não existe.",
        action: "Informe um agente válido.",
        status_code: 400,
      });
      expect(
        (await storage.listObjects()).map((object) => object.Key).sort(),
      ).toEqual(objectsBefore);
    });
  });
});
