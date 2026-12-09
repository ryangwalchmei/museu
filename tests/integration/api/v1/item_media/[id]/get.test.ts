import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import itemMedia from "models/core/item-media";
import media from "models/core/media";
import collectionItem from "models/core/collection-item";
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

describe("GET /api/v1/item_media/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item media", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/00000000-0000-0000-0000-000000000000`,
        { method: "GET", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:item_media:public".',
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
          method: "GET",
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
          'Verifique se seu usuário possui a feature "read:item_media:public".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Read private link with internal permission", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_media"],
      });
      const existing = await orchestrator.createItemMedia();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: existing.id,
        item_id: existing.item_id,
        media_asset_id: existing.media_asset_id,
        caption: existing.caption,
        alt_text: existing.alt_text,
        position: existing.position,
        is_cover: existing.is_cover,
        is_public: existing.is_public,
        created_at: existing.created_at.toISOString(),
        updated_at: existing.updated_at.toISOString(),
        deleted_at: existing.deleted_at,
        deleted_by: existing.deleted_by,
      });
    });
    test("Exclude deleted links", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_media"],
      });
      const existing = await orchestrator.createItemMedia();
      await itemMedia.softDelete(existing.id, user.id, "Correção");
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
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
    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_media"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/invalid`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo id é inválido.",
        action: "Informe um UUID válido para id.",
        status_code: 400,
      });
    });
    test("Read public link without exposing internal fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_media:public"],
      });
      const item = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      const asset = await orchestrator.createMedia({
        publication_allowed: true,
      });
      const existing = await orchestrator.createItemMedia({
        item_id: item.id,
        media_asset_id: asset.id,
        is_public: true,
        alt_text: "Vaso azul",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: existing.id,
        item_id: existing.item_id,
        media_asset_id: existing.media_asset_id,
        caption: existing.caption,
        alt_text: existing.alt_text,
        position: existing.position,
        is_cover: existing.is_cover,
      });
    });
    test("Hide private link from public reader even with publicOnly override", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_media:public"],
      });
      const item = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      const asset = await orchestrator.createMedia({
        publication_allowed: true,
      });
      const existing = await orchestrator.createItemMedia({
        item_id: item.id,
        media_asset_id: asset.id,
        alt_text: "Vaso azul",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}?publicOnly=false&is_public=false`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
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
    test("Hide withdrawn item from public reader even with publicOnly override", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_media:public"],
      });
      const item = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      const asset = await orchestrator.createMedia({
        publication_allowed: true,
      });
      const existing = await orchestrator.createItemMedia({
        item_id: item.id,
        media_asset_id: asset.id,
        alt_text: "Vaso azul",
        is_public: true,
      });
      await collectionItem.update(
        item.id,
        { publication_status: "draft" },
        user.id,
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}?publicOnly=false&is_public=false`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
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
    test("Hide inactive item from public reader even with publicOnly override", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_media:public"],
      });
      const item = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      const asset = await orchestrator.createMedia({
        publication_allowed: true,
      });
      const existing = await orchestrator.createItemMedia({
        item_id: item.id,
        media_asset_id: asset.id,
        alt_text: "Vaso azul",
        is_public: true,
      });
      await collectionItem.update(item.id, { is_active: false }, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}?publicOnly=false&is_public=false`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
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
    test("Hide revoked media from public reader even with publicOnly override", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_media:public"],
      });
      const item = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      const asset = await orchestrator.createMedia({
        publication_allowed: true,
      });
      const existing = await orchestrator.createItemMedia({
        item_id: item.id,
        media_asset_id: asset.id,
        alt_text: "Vaso azul",
        is_public: true,
      });
      await media.update(asset.id, { publication_allowed: false });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}?publicOnly=false&is_public=false`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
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
    test("Hide deleted media from public reader even with publicOnly override", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_media:public"],
      });
      const item = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      const asset = await orchestrator.createMedia({
        publication_allowed: true,
      });
      const existing = await orchestrator.createItemMedia({
        item_id: item.id,
        media_asset_id: asset.id,
        alt_text: "Vaso azul",
        is_public: true,
      });
      await media.softDelete(asset.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}?publicOnly=false&is_public=false`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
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
  });
});
