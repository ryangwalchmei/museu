import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import media from "models/core/media";
import { randomUUID } from "node:crypto";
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

describe("GET /api/v1/media/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to read media", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/media/${randomUUID()}`,
        {
          method: "GET",
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:media:public".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to read media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${randomUUID()}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:media:public".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Read private media with read:media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        id: created.id,
        storage_key: created.storage_key,
        original_filename: created.original_filename,
        media_type: created.media_type,
        mime_type: created.mime_type,
        size_bytes: created.size_bytes,
        checksum_sha256: created.checksum_sha256,
        width_px: created.width_px,
        height_px: created.height_px,
        duration_seconds: created.duration_seconds,
        creator_agent_id: created.creator_agent_id,
        captured_at: created.captured_at?.toISOString() ?? null,
        credit_line: created.credit_line,
        rights_statement: created.rights_statement,
        license_uri: created.license_uri,
        publication_allowed: created.publication_allowed,
        created_at: created.created_at?.toISOString() ?? null,
        updated_at: created.updated_at?.toISOString() ?? null,
        deleted_at: created.deleted_at?.toISOString() ?? null,
      });
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });

    test("Read public media with read:media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: true,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        id: created.id,
        storage_key: created.storage_key,
        original_filename: created.original_filename,
        media_type: created.media_type,
        mime_type: created.mime_type,
        size_bytes: created.size_bytes,
        checksum_sha256: created.checksum_sha256,
        width_px: created.width_px,
        height_px: created.height_px,
        duration_seconds: created.duration_seconds,
        creator_agent_id: created.creator_agent_id,
        captured_at: created.captured_at?.toISOString() ?? null,
        credit_line: created.credit_line,
        rights_statement: created.rights_statement,
        license_uri: created.license_uri,
        publication_allowed: created.publication_allowed,
        created_at: created.created_at?.toISOString() ?? null,
        updated_at: created.updated_at?.toISOString() ?? null,
        deleted_at: created.deleted_at?.toISOString() ?? null,
      });
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });

    test("Read public media with read:media:public", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: true,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        id: created.id,
        original_filename: created.original_filename,
        media_type: created.media_type,
        mime_type: created.mime_type,
        size_bytes: created.size_bytes,
        width_px: created.width_px,
        height_px: created.height_px,
        duration_seconds: created.duration_seconds,
        creator_agent_id: created.creator_agent_id,
        captured_at: created.captured_at?.toISOString() ?? null,
        credit_line: created.credit_line,
        rights_statement: created.rights_statement,
        license_uri: created.license_uri,
      });
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });

    test("Hide private media from a user with only the public read permission", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "A mídia informada não foi encontrada.",
        action: "Verifique se os parâmetros enviados na consulta estão certos.",
        status_code: 404,
      });
    });

    test("Reject an invalid media ID with read:media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/invalid-id`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "ID da mídia inválido.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
    });

    test("Reject a nonexistent media ID with read:media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${randomUUID()}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "A mídia informada não foi encontrada.",
        action: "Verifique se o ID informado está correto.",
        status_code: 404,
      });
    });

    test("Hide deleted media with read:media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: true,
      });
      await media.softDelete(created.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "A mídia informada não foi encontrada.",
        action: "Verifique se o ID informado está correto.",
        status_code: 404,
      });
    });

    test("Reject an invalid media ID with read:media:public", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/invalid-id`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "ID da mídia inválido.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
    });

    test("Reject a nonexistent media ID with read:media:public", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${randomUUID()}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "A mídia informada não foi encontrada.",
        action: "Verifique se o ID informado está correto.",
        status_code: 404,
      });
    });

    test("Hide deleted media with read:media:public", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: true,
      });
      await media.softDelete(created.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "A mídia informada não foi encontrada.",
        action: "Verifique se o ID informado está correto.",
        status_code: 404,
      });
    });
  });
});
