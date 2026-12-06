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

describe("GET /api/v1/media", () => {
  describe("Anonymous user", () => {
    test("Should not be able to read media", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/media?search=`, {
        method: "GET",
      });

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

      const response = await fetch(`${webserver.origin}/api/v1/media?search=`, {
        method: "GET",
        headers: { Cookie: `session_id=${session.token}` },
      });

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
    test("List public and private media with all internal fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const marker = randomUUID();
      const publicMedia = await orchestrator.createMedia({
        original_filename: `${marker}-public.png`,
        publication_allowed: true,
      });
      const privateMedia = await orchestrator.createMedia({
        original_filename: `${marker}-private.png`,
        publication_allowed: false,
      });
      const deleted = await orchestrator.createMedia({
        original_filename: `${marker}-deleted.png`,
        publication_allowed: true,
      });
      await media.softDelete(deleted.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?search=${marker}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual([
        {
          id: privateMedia.id,
          storage_key: privateMedia.storage_key,
          original_filename: privateMedia.original_filename,
          media_type: privateMedia.media_type,
          mime_type: privateMedia.mime_type,
          size_bytes: privateMedia.size_bytes,
          checksum_sha256: privateMedia.checksum_sha256,
          width_px: privateMedia.width_px,
          height_px: privateMedia.height_px,
          duration_seconds: privateMedia.duration_seconds,
          creator_agent_id: privateMedia.creator_agent_id,
          captured_at: privateMedia.captured_at?.toISOString() ?? null,
          credit_line: privateMedia.credit_line,
          rights_statement: privateMedia.rights_statement,
          license_uri: privateMedia.license_uri,
          publication_allowed: privateMedia.publication_allowed,
          created_at: privateMedia.created_at?.toISOString() ?? null,
          updated_at: privateMedia.updated_at?.toISOString() ?? null,
          deleted_at: privateMedia.deleted_at?.toISOString() ?? null,
        },
        {
          id: publicMedia.id,
          storage_key: publicMedia.storage_key,
          original_filename: publicMedia.original_filename,
          media_type: publicMedia.media_type,
          mime_type: publicMedia.mime_type,
          size_bytes: publicMedia.size_bytes,
          checksum_sha256: publicMedia.checksum_sha256,
          width_px: publicMedia.width_px,
          height_px: publicMedia.height_px,
          duration_seconds: publicMedia.duration_seconds,
          creator_agent_id: publicMedia.creator_agent_id,
          captured_at: publicMedia.captured_at?.toISOString() ?? null,
          credit_line: publicMedia.credit_line,
          rights_statement: publicMedia.rights_statement,
          license_uri: publicMedia.license_uri,
          publication_allowed: publicMedia.publication_allowed,
          created_at: publicMedia.created_at?.toISOString() ?? null,
          updated_at: publicMedia.updated_at?.toISOString() ?? null,
          deleted_at: publicMedia.deleted_at?.toISOString() ?? null,
        },
      ]);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });

    test("Return an empty list for unmatched search with read:media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?search=${randomUUID()}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual([]);
    });

    test("List only public media with public fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });
      const marker = randomUUID();
      const publicMedia = await orchestrator.createMedia({
        original_filename: `${marker}-public.png`,
        publication_allowed: true,
      });
      const privateMedia = await orchestrator.createMedia({
        original_filename: `${marker}-private.png`,
        publication_allowed: false,
      });
      const deleted = await orchestrator.createMedia({
        original_filename: `${marker}-deleted.png`,
        publication_allowed: true,
      });
      await media.softDelete(deleted.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?search=${marker}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual([
        {
          id: publicMedia.id,
          original_filename: publicMedia.original_filename,
          media_type: publicMedia.media_type,
          mime_type: publicMedia.mime_type,
          size_bytes: publicMedia.size_bytes,
          width_px: publicMedia.width_px,
          height_px: publicMedia.height_px,
          duration_seconds: publicMedia.duration_seconds,
          creator_agent_id: publicMedia.creator_agent_id,
          captured_at: publicMedia.captured_at?.toISOString() ?? null,
          credit_line: publicMedia.credit_line,
          rights_statement: publicMedia.rights_statement,
          license_uri: publicMedia.license_uri,
        },
      ]);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(responseBody.map((item: { id: string }) => item.id)).not.toContain(
        privateMedia.id,
      );
    });

    test("Return an empty list for unmatched search with read:media:public", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?search=${randomUUID()}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual([]);
    });

    test("Public permission cannot expose private media through publication_allowed=false", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });
      const marker = randomUUID();
      const created = await orchestrator.createMedia({
        original_filename: `${marker}-public.png`,
        publication_allowed: true,
      });
      await orchestrator.createMedia({
        original_filename: `${marker}-private.png`,
        publication_allowed: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?search=${marker}&publication_allowed=false`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual([
        {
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
        },
      ]);
    });

    test("Public permission overrides an invalid publication filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media:public"],
      });
      const marker = randomUUID();
      const created = await orchestrator.createMedia({
        original_filename: `${marker}.png`,
        publication_allowed: true,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?search=${marker}&publication_allowed=invalid`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual([
        {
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
        },
      ]);
    });

    test("Filter publication_allowed=true", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const marker = randomUUID();
      const created = await orchestrator.createMedia({
        original_filename: `${marker}-match.png`,
        publication_allowed: true,
      });
      await orchestrator.createMedia({
        original_filename: `${marker}-other.png`,
        publication_allowed: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?search=${marker}&publication_allowed=true`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual([
        {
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
        },
      ]);
    });

    test("Filter publication_allowed=false", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const marker = randomUUID();
      const created = await orchestrator.createMedia({
        original_filename: `${marker}-match.png`,
        publication_allowed: false,
      });
      await orchestrator.createMedia({
        original_filename: `${marker}-other.png`,
        publication_allowed: true,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?search=${marker}&publication_allowed=false`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual([
        {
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
        },
      ]);
    });

    test("Filter by media type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const marker = randomUUID();
      const created = await orchestrator.createMedia({
        original_filename: `${marker}.png`,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?search=${marker}&media_type=image`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual([
        {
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
        },
      ]);
    });

    test("Exclude images when filtering audio", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const marker = randomUUID();
      await orchestrator.createMedia({ original_filename: `${marker}.png` });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?search=${marker}&media_type=audio`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual([]);
    });

    test("Filter by creator ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const creator = await orchestrator.createAnAgent();
      const marker = randomUUID();
      const created = await orchestrator.createMedia({
        original_filename: `${marker}-match.png`,
        creator_agent_id: creator.id,
      });
      await orchestrator.createMedia({
        original_filename: `${marker}-other.png`,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?search=${marker}&creator_agent_id=${creator.id}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual([
        {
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
        },
      ]);
    });

    test("Trim search whitespace and match filenames case-insensitively", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const marker = randomUUID();
      const created = await orchestrator.createMedia({
        original_filename: `${marker}-FLORA.png`,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?search=${encodeURIComponent(`  ${marker}-flora  `)}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual([
        {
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
        },
      ]);
    });

    test("Treat SQL wildcard characters as literal search text", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });
      const marker = randomUUID();
      const created = await orchestrator.createMedia({
        original_filename: `${marker}%_.png`,
      });
      await orchestrator.createMedia({
        original_filename: `${marker}other.png`,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?search=${encodeURIComponent(`${marker}%_`)}`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual([
        {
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
        },
      ]);
    });

    test("Reject invalid media type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?media_type=document`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tipo de mídia inválido.",
        action: "Informe image, audio ou video.",
        status_code: 400,
      });
    });

    test("Reject repeated media type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?media_type=image&media_type=audio`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tipo de mídia inválido.",
        action: "Informe image, audio ou video.",
        status_code: 400,
      });
    });

    test("Reject invalid publication filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?publication_allowed=invalid`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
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
    });

    test("Reject repeated publication filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?publication_allowed=true&publication_allowed=false`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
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
    });

    test("Reject invalid creator filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?creator_agent_id=invalid`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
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
    });

    test("Reject repeated search", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media?search=one&search=two`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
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

    test("Reject an empty query under the current input validation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:media"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/media`, {
        method: "GET",
        headers: { Cookie: `session_id=${session.token}` },
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nenhum dado foi enviado para atualização.",
        action: "Preencha os campos requeridos e tente novamente.",
        status_code: 400,
      });
    });
  });
});
