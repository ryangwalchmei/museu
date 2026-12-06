import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import storage from "infra/storage";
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

describe("PATCH /api/v1/media/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to update media", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/media/${randomUUID()}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ credit_line: "Unauthorized" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:media".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to update media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${randomUUID()}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ credit_line: "Unauthorized" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:media".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Update every editable metadata field with only update:media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const creator = await orchestrator.createAnAgent();
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            original_filename: "updated.png",
            creator_agent_id: creator.id,
            captured_at: "2024-06-07T08:09:10.000Z",
            credit_line: "Updated credit",
            rights_statement: "Updated rights",
            license_uri: "https://example.com/license",
            publication_allowed: true,
          }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        id: created.id,
        storage_key: created.storage_key,
        original_filename: "updated.png",
        media_type: created.media_type,
        mime_type: created.mime_type,
        size_bytes: created.size_bytes,
        checksum_sha256: created.checksum_sha256,
        width_px: created.width_px,
        height_px: created.height_px,
        duration_seconds: created.duration_seconds,
        creator_agent_id: creator.id,
        captured_at: "2024-06-07T08:09:10.000Z",
        credit_line: "Updated credit",
        rights_statement: "Updated rights",
        license_uri: "https://example.com/license",
        publication_allowed: true,
        created_at: created.created_at?.toISOString() ?? null,
        updated_at: expect.any(String),
        deleted_at: created.deleted_at?.toISOString() ?? null,
      });
      const persisted = await media.findOneById(created.id);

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
        new Date(responseBody.updated_at).getTime(),
      ).toBeGreaterThanOrEqual(created.updated_at.getTime());
      expect(Buffer.from(await storage.download(created.storage_key))).toEqual(
        orchestrator.getTestImageBuffer(),
      );
    });

    test("Preserve omitted metadata", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({
        credit_line: "Original",
        rights_statement: "Original rights",
        publication_allowed: true,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ credit_line: "Changed" }),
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
        credit_line: "Changed",
        rights_statement: created.rights_statement,
        license_uri: created.license_uri,
        publication_allowed: created.publication_allowed,
        created_at: created.created_at?.toISOString() ?? null,
        updated_at: expect.any(String),
        deleted_at: created.deleted_at?.toISOString() ?? null,
      });
      const persisted = await media.findOneById(created.id);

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
        new Date(responseBody.updated_at).getTime(),
      ).toBeGreaterThanOrEqual(created.updated_at.getTime());
      expect(Buffer.from(await storage.download(created.storage_key))).toEqual(
        orchestrator.getTestImageBuffer(),
      );
    });

    test("Clear nullable metadata", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const creator = await orchestrator.createAnAgent();
      const created = await orchestrator.createMedia({
        creator_agent_id: creator.id,
        captured_at: "2024-01-01",
        credit_line: "Credit",
        rights_statement: "Rights",
        license_uri: "https://example.com",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            creator_agent_id: null,
            captured_at: null,
            credit_line: null,
            rights_statement: null,
            license_uri: null,
          }),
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
        creator_agent_id: null,
        captured_at: null,
        credit_line: null,
        rights_statement: null,
        license_uri: null,
        publication_allowed: created.publication_allowed,
        created_at: created.created_at?.toISOString() ?? null,
        updated_at: expect.any(String),
        deleted_at: created.deleted_at?.toISOString() ?? null,
      });
      const persisted = await media.findOneById(created.id);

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
        new Date(responseBody.updated_at).getTime(),
      ).toBeGreaterThanOrEqual(created.updated_at.getTime());
      expect(Buffer.from(await storage.download(created.storage_key))).toEqual(
        orchestrator.getTestImageBuffer(),
      );
    });

    test("Trim the filename and normalize blank optional text", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({
        credit_line: "Credit",
        rights_statement: "Rights",
        license_uri: "https://example.com",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            original_filename: "  trimmed.png  ",
            credit_line: "  ",
            rights_statement: "",
            license_uri: " ",
          }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        id: created.id,
        storage_key: created.storage_key,
        original_filename: "trimmed.png",
        media_type: created.media_type,
        mime_type: created.mime_type,
        size_bytes: created.size_bytes,
        checksum_sha256: created.checksum_sha256,
        width_px: created.width_px,
        height_px: created.height_px,
        duration_seconds: created.duration_seconds,
        creator_agent_id: created.creator_agent_id,
        captured_at: created.captured_at?.toISOString() ?? null,
        credit_line: null,
        rights_statement: null,
        license_uri: null,
        publication_allowed: created.publication_allowed,
        created_at: created.created_at?.toISOString() ?? null,
        updated_at: expect.any(String),
        deleted_at: created.deleted_at?.toISOString() ?? null,
      });
      const persisted = await media.findOneById(created.id);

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
        new Date(responseBody.updated_at).getTime(),
      ).toBeGreaterThanOrEqual(created.updated_at.getTime());
      expect(Buffer.from(await storage.download(created.storage_key))).toEqual(
        orchestrator.getTestImageBuffer(),
      );
    });

    test("Ignore protected storage and audit fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            credit_line: "Allowed",
            id: randomUUID(),
            storage_key: "forged/key",
            media_type: "video",
            mime_type: "video/mp4",
            size_bytes: 9999,
            checksum_sha256: "0".repeat(64),
            width_px: 99,
            height_px: 99,
            duration_seconds: 99,
            created_at: "2000-01-01",
            updated_at: "2000-01-01",
            deleted_at: "2000-01-01",
          }),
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
        credit_line: "Allowed",
        rights_statement: created.rights_statement,
        license_uri: created.license_uri,
        publication_allowed: created.publication_allowed,
        created_at: created.created_at?.toISOString() ?? null,
        updated_at: expect.any(String),
        deleted_at: created.deleted_at?.toISOString() ?? null,
      });
      const persisted = await media.findOneById(created.id);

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
        new Date(responseBody.updated_at).getTime(),
      ).toBeGreaterThanOrEqual(created.updated_at.getTime());
      expect(Buffer.from(await storage.download(created.storage_key))).toEqual(
        orchestrator.getTestImageBuffer(),
      );
    });

    test("Publish private media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ publication_allowed: true }),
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
        publication_allowed: true,
        created_at: created.created_at?.toISOString() ?? null,
        updated_at: expect.any(String),
        deleted_at: created.deleted_at?.toISOString() ?? null,
      });
      const persisted = await media.findOneById(created.id);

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
        new Date(responseBody.updated_at).getTime(),
      ).toBeGreaterThanOrEqual(created.updated_at.getTime());
      expect(Buffer.from(await storage.download(created.storage_key))).toEqual(
        orchestrator.getTestImageBuffer(),
      );
    });

    test("Make public media private", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: true,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ publication_allowed: false }),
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
        publication_allowed: false,
        created_at: created.created_at?.toISOString() ?? null,
        updated_at: expect.any(String),
        deleted_at: created.deleted_at?.toISOString() ?? null,
      });
      const persisted = await media.findOneById(created.id);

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
        new Date(responseBody.updated_at).getTime(),
      ).toBeGreaterThanOrEqual(created.updated_at.getTime());
      expect(Buffer.from(await storage.download(created.storage_key))).toEqual(
        orchestrator.getTestImageBuffer(),
      );
    });

    test("Accept the string true", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ publication_allowed: "true" }),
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
        publication_allowed: true,
        created_at: created.created_at?.toISOString() ?? null,
        updated_at: expect.any(String),
        deleted_at: created.deleted_at?.toISOString() ?? null,
      });
      const persisted = await media.findOneById(created.id);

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
        new Date(responseBody.updated_at).getTime(),
      ).toBeGreaterThanOrEqual(created.updated_at.getTime());
      expect(Buffer.from(await storage.download(created.storage_key))).toEqual(
        orchestrator.getTestImageBuffer(),
      );
    });

    test("Accept the string false", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: true,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ publication_allowed: "false" }),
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
        publication_allowed: false,
        created_at: created.created_at?.toISOString() ?? null,
        updated_at: expect.any(String),
        deleted_at: created.deleted_at?.toISOString() ?? null,
      });
      const persisted = await media.findOneById(created.id);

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
        new Date(responseBody.updated_at).getTime(),
      ).toBeGreaterThanOrEqual(created.updated_at.getTime());
      expect(Buffer.from(await storage.download(created.storage_key))).toEqual(
        orchestrator.getTestImageBuffer(),
      );
    });

    test("Reject an empty body", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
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
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject an empty filename", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ original_filename: "" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome original do arquivo não informado.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject a whitespace filename", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ original_filename: "  " }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome original do arquivo não informado.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject a null filename", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ original_filename: null }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome original do arquivo não informado.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject an invalid filename type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ original_filename: 123 }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome original do arquivo não informado.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject invalid publication permission", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ publication_allowed: "yes" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Permissão de publicação inválida.",
        action: "Informe true ou false.",
        status_code: 400,
      });
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject null publication permission", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ publication_allowed: null }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Permissão de publicação inválida.",
        action: "Informe true ou false.",
        status_code: 400,
      });
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject numeric publication permission", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ publication_allowed: 1 }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Permissão de publicação inválida.",
        action: "Informe true ou false.",
        status_code: 400,
      });
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject an invalid capture date", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ captured_at: "invalid-date" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Data de produção da mídia inválida.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject a numeric capture date", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ captured_at: 123 }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Data de produção da mídia inválida.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject an invalid creator ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ creator_agent_id: "invalid-id" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "ID do agente criador inválido.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject a nonexistent creator", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ creator_agent_id: randomUUID() }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O agente criador informado não existe.",
        action: "Informe um agente válido.",
        status_code: 400,
      });
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject a non-text credit_line", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ credit_line: 123 }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo credit_line é inválido.",
        action: "Informe um texto válido.",
        status_code: 400,
      });
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject a non-text rights_statement", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ rights_statement: 123 }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo rights_statement é inválido.",
        action: "Informe um texto válido.",
        status_code: 400,
      });
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject a non-text license_uri", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ license_uri: 123 }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo license_uri é inválido.",
        action: "Informe um texto válido.",
        status_code: 400,
      });
      expect(await media.findOneById(created.id)).toEqual(created);
    });

    test("Reject an invalid media ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/invalid-id`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ credit_line: "Changed" }),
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

    test("Reject a nonexistent media ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${randomUUID()}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ credit_line: "Changed" }),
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

    test("Reject updates to deleted media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:media"],
      });
      const created = await orchestrator.createMedia({});
      await media.softDelete(created.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ credit_line: "Changed" }),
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
