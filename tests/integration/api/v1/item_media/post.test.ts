import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import database from "infra/database";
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

describe("POST /api/v1/item_media", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item media", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:item_media".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access item media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:item_media".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Create private link with defaults and ignore protected fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          item_id: item.id,
          media_asset_id: asset.id,
          id: randomUUID(),
          deleted_at: new Date(),
          deleted_by: randomUUID(),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        media_asset_id: asset.id,
        caption: null,
        alt_text: null,
        position: 0,
        is_cover: false,
        is_public: false,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });
    test("Create public image cover with caption and accessible description", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      const asset = await orchestrator.createMedia({
        publication_allowed: true,
      });
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          item_id: item.id,
          media_asset_id: asset.id,
          caption: " Vista frontal ",
          alt_text: " Vaso azul com alças ",
          position: 2,
          is_cover: true,
          is_public: true,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        media_asset_id: asset.id,
        caption: "Vista frontal",
        alt_text: "Vaso azul com alças",
        position: 2,
        is_cover: true,
        is_public: true,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });
    test("Reject missing media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{ item_id: item.id, media_asset_id: asset.id },
          media_asset_id: undefined,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo media_asset_id é inválido.",
        action: "Informe um UUID válido para media_asset_id.",
        status_code: 400,
      });
    });
    test("Reject negative position", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{ item_id: item.id, media_asset_id: asset.id },
          position: -1,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo position é inválido.",
        action: "Informe um número inteiro entre 0 e 2147483647.",
        status_code: 400,
      });
    });
    test("Reject fractional position", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{ item_id: item.id, media_asset_id: asset.id },
          position: 1.5,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo position é inválido.",
        action: "Informe um número inteiro entre 0 e 2147483647.",
        status_code: 400,
      });
    });
    test("Reject non boolean cover", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{ item_id: item.id, media_asset_id: asset.id },
          is_cover: "true",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo is_cover é inválido.",
        action: "Informe true ou false para is_cover.",
        status_code: 400,
      });
    });
    test("Reject non boolean publication", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{ item_id: item.id, media_asset_id: asset.id },
          is_public: null,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo is_public é inválido.",
        action: "Informe true ou false para is_public.",
        status_code: 400,
      });
    });
    test("Reject non text caption", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{ item_id: item.id, media_asset_id: asset.id },
          caption: [],
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo caption é inválido.",
        action: "Informe um texto ou null para caption.",
        status_code: 400,
      });
    });
    test("Reject unknown item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{ item_id: item.id, media_asset_id: asset.id },
          item_id: randomUUID(),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Item do acervo inválido.",
        action: "Selecione um item existente e não excluído.",
        status_code: 400,
      });
    });
    test("Reject unknown media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{ item_id: item.id, media_asset_id: asset.id },
          media_asset_id: randomUUID(),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Mídia inválida.",
        action: "Selecione uma mídia existente e não excluída.",
        status_code: 400,
      });
    });
    test("Reject publication of draft item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...{ item_id: item.id, media_asset_id: asset.id },
          is_public: true,
          alt_text: "Descrição",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O item não está disponível para publicação.",
        action: "Publique e ative o item antes de tornar o vínculo público.",
        status_code: 400,
      });
    });
    test("Reject publication without media authorization", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      const asset = await orchestrator.createMedia({
        publication_allowed: true,
      });
      await media.update(asset.id, { publication_allowed: false });
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          item_id: item.id,
          media_asset_id: asset.id,
          is_public: true,
          alt_text: "Descrição",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "A mídia não possui autorização de publicação.",
        action:
          "Autorize a publicação da mídia antes de tornar o vínculo público.",
        status_code: 400,
      });
    });
    test("Require accessible description for public images", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      const asset = await orchestrator.createMedia({
        publication_allowed: true,
      });
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          item_id: item.id,
          media_asset_id: asset.id,
          is_public: true,
          alt_text: "  ",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Imagens públicas precisam de descrição acessível.",
        action: "Preencha alt_text antes de tornar o vínculo público.",
        status_code: 400,
      });
    });
    test("Reject audio as cover", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      await database.query({
        text: "UPDATE media SET media_type='audio',mime_type='audio/mpeg',width_px=NULL,height_px=NULL WHERE id=$1",
        values: [asset.id],
      });
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          item_id: item.id,
          media_asset_id: asset.id,
          is_cover: true,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "A capa deve ser uma imagem.",
        action: "Selecione uma mídia do tipo imagem para a capa.",
        status_code: 400,
      });
    });
    test("Reject deleted item", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      await collectionItem.softDelete(item.id, user.id, "Exclusão de teste");
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ item_id: item.id, media_asset_id: asset.id }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Item do acervo inválido.",
        action: "Selecione um item existente e não excluído.",
        status_code: 400,
      });
    });
    test("Reject deleted media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      await media.softDelete(asset.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ item_id: item.id, media_asset_id: asset.id }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Mídia inválida.",
        action: "Selecione uma mídia existente e não excluída.",
        status_code: 400,
      });
    });
    test("Reject duplicate link for same item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      await orchestrator.createItemMedia({
        item_id: item.id,
        media_asset_id: asset.id,
      });
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ item_id: item.id, media_asset_id: asset.id }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Esta mídia já está vinculada ao item.",
        action: "Edite o vínculo existente ou selecione outra mídia.",
        status_code: 400,
      });
    });
    test("Reject a second cover", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      await orchestrator.createItemMedia({ item_id: item.id, is_cover: true });
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          item_id: item.id,
          media_asset_id: asset.id,
          is_cover: true,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O item já possui uma capa.",
        action: "Desmarque a capa atual antes de escolher outra imagem.",
        status_code: 400,
      });
    });
    test("Reuse media link after logical deletion", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      const existing = await orchestrator.createItemMedia({
        item_id: item.id,
        media_asset_id: asset.id,
        is_cover: true,
      });
      await itemMedia.softDelete(existing.id, user.id, "Correção do vínculo");
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          item_id: item.id,
          media_asset_id: asset.id,
          is_cover: true,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        media_asset_id: asset.id,
        caption: null,
        alt_text: null,
        position: 0,
        is_cover: true,
        is_public: false,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
      expect(responseBody.id).not.toBe(existing.id);
    });
    test("Reject concurrent duplicate links", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const asset = await orchestrator.createMedia();
      const [first, second] = await Promise.all([
        fetch(`${webserver.origin}/api/v1/item_media`, {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ item_id: item.id, media_asset_id: asset.id }),
        }),
        fetch(`${webserver.origin}/api/v1/item_media`, {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ item_id: item.id, media_asset_id: asset.id }),
        }),
      ]);
      const firstBody = await first.json();
      const secondBody = await second.json();
      expect([first.status, second.status].sort()).toEqual([201, 400]);
      const response = first.status === 400 ? first : second;
      const responseBody = first.status === 400 ? firstBody : secondBody;
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Esta mídia já está vinculada ao item.",
        action: "Edite o vínculo existente ou selecione outra mídia.",
        status_code: 400,
      });
      const saved = await itemMedia.listAll({ item_id: item.id });
      expect(saved).toHaveLength(1);
    });
    test("Reject concurrent covers", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const firstAsset = await orchestrator.createMedia();
      const secondAsset = await orchestrator.createMedia();
      const [first, second] = await Promise.all([
        fetch(`${webserver.origin}/api/v1/item_media`, {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            media_asset_id: firstAsset.id,
            is_cover: true,
          }),
        }),
        fetch(`${webserver.origin}/api/v1/item_media`, {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            media_asset_id: secondAsset.id,
            is_cover: true,
          }),
        }),
      ]);
      const firstBody = await first.json();
      const secondBody = await second.json();
      expect([first.status, second.status].sort()).toEqual([201, 400]);
      const response = first.status === 400 ? first : second;
      const responseBody = first.status === 400 ? firstBody : secondBody;
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O item já possui uma capa.",
        action: "Desmarque a capa atual antes de escolher outra imagem.",
        status_code: 400,
      });
      const saved = await itemMedia.listAll({ item_id: item.id });
      expect(saved).toHaveLength(1);
    });
    test("Read permission does not grant mutation access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_media"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/item_media`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:item_media".',
        status_code: 403,
      });
    });
  });
});
