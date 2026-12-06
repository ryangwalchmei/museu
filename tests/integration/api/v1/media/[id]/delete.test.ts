import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import storage from "infra/storage";
import webserver from "infra/webserver";
import type { Media } from "models/core/media";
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

describe("DELETE /api/v1/media/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to delete media", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/media/${randomUUID()}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: "Exclusão de teste" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "delete:media".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to delete media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${randomUUID()}`,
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
        action: 'Verifique se seu usuário possui a feature "delete:media".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Soft-delete public media and retain the stored file", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: true,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      // Successful DELETE returns 204 without a JSON body.

      const responseBody = await response.text();
      expect(response.status).toBe(204);
      expect(responseBody).toBe("");
      const result = await database.query<Media>({
        text: "SELECT * FROM media WHERE id = $1",
        values: [created.id],
      });
      expect(result.rows).toEqual([
        {
          ...created,
          publication_allowed: false,
          deleted_at: expect.any(Date),
          updated_at: expect.any(Date),
        },
      ]);
      expect(result.rows[0].deleted_at).toEqual(result.rows[0].updated_at);
      expect(await storage.exists(created.storage_key)).toBe(true);
      expect(Buffer.from(await storage.download(created.storage_key))).toEqual(
        orchestrator.getTestImageBuffer(),
      );
      await expect(media.findOneById(created.id)).rejects.toThrow(
        "A mídia informada não foi encontrada.",
      );
    });

    test("Soft-delete private media and retain the stored file", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:media"],
      });
      const created = await orchestrator.createMedia({
        publication_allowed: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      // Successful DELETE returns 204 without a JSON body.

      const responseBody = await response.text();
      expect(response.status).toBe(204);
      expect(responseBody).toBe("");
      const result = await database.query<Media>({
        text: "SELECT * FROM media WHERE id = $1",
        values: [created.id],
      });
      expect(result.rows).toEqual([
        {
          ...created,
          publication_allowed: false,
          deleted_at: expect.any(Date),
          updated_at: expect.any(Date),
        },
      ]);
      expect(result.rows[0].deleted_at).toEqual(result.rows[0].updated_at);
      expect(await storage.exists(created.storage_key)).toBe(true);
      expect(Buffer.from(await storage.download(created.storage_key))).toEqual(
        orchestrator.getTestImageBuffer(),
      );
      await expect(media.findOneById(created.id)).rejects.toThrow(
        "A mídia informada não foi encontrada.",
      );
    });

    test("Reject an invalid media ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/invalid-id`,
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
        message: "ID da mídia inválido.",
        action: "Ajuste os dados enviados e tente novamente.",
        status_code: 400,
      });
    });

    test("Reject a nonexistent media ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:media"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${randomUUID()}`,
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
        message: "A mídia informada não foi encontrada.",
        action: "Verifique se o ID informado está correto.",
        status_code: 404,
      });
    });

    test("Reject an already deleted media ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:media"],
      });
      const created = await orchestrator.createMedia({});
      await media.softDelete(created.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/media/${created.id}`,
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
        message: "A mídia informada não foi encontrada.",
        action: "Verifique se o ID informado está correto.",
        status_code: 404,
      });
    });
  });
});
