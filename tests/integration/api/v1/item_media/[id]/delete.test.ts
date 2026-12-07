import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import storage from "infra/storage";
import webserver from "infra/webserver";
import itemMedia from "models/core/item-media";
import media from "models/core/media";
import orchestrator from "tests/orchestrator";

let canCleanStorage = false;

beforeAll(async () => {
  if (!process.env.STORAGE_BUCKET?.includes("test")) {
    throw new Error("Use um bucket dedicado de testes (nome contendo test).");
  }
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  canCleanStorage = true;
  await orchestrator.deleteAllStorageObjects();
});

afterAll(async () => {
  if (canCleanStorage) await orchestrator.deleteAllStorageObjects();
});

describe("DELETE /api/v1/item_media/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item media", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/00000000-0000-0000-0000-000000000000`,
        { method: "DELETE", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "delete:item_media".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access item media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/00000000-0000-0000-0000-000000000000`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "delete:item_media".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Delete only link retaining media and stored file with audit reason", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_media"],
      });
      const existing = await orchestrator.createItemMedia({ is_cover: true });
      const asset = await media.findOneById(existing.media_asset_id);
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Vínculo incorreto" }),
        },
      );
      expect(response.status).toBe(204);
      expect(await response.text()).toBe("");
      expect(await media.findOneById(asset.id)).toEqual(asset);
      expect(Buffer.from(await storage.download(asset.storage_key))).toEqual(
        orchestrator.getTestImageBuffer(),
      );
      const result = await database.query({
        text: "SELECT * FROM item_media WHERE id=$1",
        values: [existing.id],
      });
      expect(result.rows[0]).toEqual({
        ...existing,
        deleted_at: expect.any(Date),
        deleted_by: user.id,
        updated_at: expect.any(Date),
      });
      const audit = await database.query({
        text: "SELECT * FROM audit_events WHERE entity_type='item_media' AND entity_id=$1 AND action='soft_delete'",
        values: [existing.id],
      });
      expect(audit.rows).toHaveLength(1);
      expect(audit.rows[0].reason).toBe("Vínculo incorreto");
      expect(audit.rows[0].actor_user_id).toBe(user.id);
    });
    test("Reject missing justification", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_media"],
      });
      const existing = await orchestrator.createItemMedia({ is_cover: true });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}`,
        {
          method: "DELETE",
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
        message: "Justificativa obrigatória.",
        action: "Informe o motivo da operação.",
        status_code: 400,
      });
      expect(await itemMedia.findOneById(existing.id)).toEqual(existing);
    });
    test("Reject repeated deletion", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_media"],
      });
      const existing = await orchestrator.createItemMedia({ is_cover: true });
      await itemMedia.softDelete(existing.id, user.id, "Correção");
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Repetição" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Vínculo de mídia não encontrado.",
        action: "Verifique se o identificador está correto.",
        status_code: 404,
      });
    });
    test("Read permission does not grant mutation access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_media"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/00000000-0000-0000-0000-000000000000`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "delete:item_media".',
        status_code: 403,
      });
    });
  });
});
