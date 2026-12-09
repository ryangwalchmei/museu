import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import database from "infra/database";
import webserver from "infra/webserver";
import itemMedia from "models/core/item-media";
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

describe("PATCH /api/v1/item_media/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item media", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/00000000-0000-0000-0000-000000000000`,
        { method: "PATCH", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:item_media".',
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
          method: "PATCH",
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
          'Verifique se seu usuário possui a feature "update:item_media".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Update metadata and ignore relationship and protected fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const existing = await orchestrator.createItemMedia();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            caption: " Nova legenda ",
            alt_text: "Descrição",
            position: 3,
            is_cover: true,
            item_id: randomUUID(),
            media_asset_id: randomUUID(),
            deleted_at: new Date(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: existing.id,
        item_id: existing.item_id,
        media_asset_id: existing.media_asset_id,
        caption: "Nova legenda",
        alt_text: "Descrição",
        position: 3,
        is_cover: true,
        is_public: existing.is_public,
        created_at: existing.created_at.toISOString(),
        updated_at: expect.any(String),
        deleted_at: existing.deleted_at,
        deleted_by: existing.deleted_by,
      });
      const audit = await database.query({
        text: "SELECT * FROM audit_events WHERE entity_type='item_media' AND entity_id=$1 AND action='update'",
        values: [existing.id],
      });
      expect(audit.rows).toHaveLength(1);
      expect(audit.rows[0].actor_user_id).toBe(user.id);
      expect(audit.rows[0].before_data.caption).toBe(null);
      expect(audit.rows[0].after_data.caption).toBe("Nova legenda");
    });
    test("Publish link with accessible description", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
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
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ is_public: true, alt_text: "Vaso azul" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: existing.id,
        item_id: existing.item_id,
        media_asset_id: existing.media_asset_id,
        caption: existing.caption,
        alt_text: "Vaso azul",
        position: existing.position,
        is_cover: existing.is_cover,
        is_public: true,
        created_at: existing.created_at.toISOString(),
        updated_at: expect.any(String),
        deleted_at: existing.deleted_at,
        deleted_by: existing.deleted_by,
      });
    });
    test("Reject clearing accessible description while still public", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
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
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ alt_text: null }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Imagens públicas precisam de descrição acessível.",
        action: "Preencha alt_text antes de tornar o vínculo público.",
        status_code: 400,
      });
      expect(await itemMedia.findOneById(existing.id)).toEqual(existing);
    });
    test("Make link private and clear description", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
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
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ is_public: false, alt_text: null }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: existing.id,
        item_id: existing.item_id,
        media_asset_id: existing.media_asset_id,
        caption: existing.caption,
        alt_text: null,
        position: existing.position,
        is_cover: existing.is_cover,
        is_public: false,
        created_at: existing.created_at.toISOString(),
        updated_at: expect.any(String),
        deleted_at: existing.deleted_at,
        deleted_by: existing.deleted_by,
      });
    });
    test("Reject empty update", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const existing = await orchestrator.createItemMedia();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}`,
        {
          method: "PATCH",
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
        message: "Nenhum dado foi enviado para atualização.",
        action: "Preencha os campos requeridos e tente novamente.",
        status_code: 400,
      });
    });
    test("Replace the current cover and audit both links without changing other items", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const existing = await orchestrator.createItemMedia();
      const previous = await orchestrator.createItemMedia({
        item_id: existing.item_id,
        is_cover: true,
        caption: "Capa anterior",
        position: 5,
      });
      const other = await orchestrator.createItemMedia({ is_cover: true });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ is_cover: true }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...existing,
        is_cover: true,
        created_at: existing.created_at.toISOString(),
        updated_at: expect.any(String),
      });
      expect(await itemMedia.findOneById(previous.id)).toEqual({
        ...previous,
        is_cover: false,
        updated_at: expect.any(Date),
      });
      expect(await itemMedia.findOneById(other.id)).toEqual(other);
      const audit = await database.query({
        text: "SELECT * FROM audit_events WHERE entity_type='item_media' AND entity_id = ANY($1::uuid[]) AND action='update' ORDER BY entity_id",
        values: [[existing.id, previous.id]],
      });
      expect(audit.rows).toHaveLength(2);
      for (const event of audit.rows) {
        expect(event.actor_user_id).toBe(user.id);
        expect(event.before_data.is_cover).toBe(
          event.entity_id === previous.id,
        );
        expect(event.after_data.is_cover).toBe(event.entity_id === existing.id);
      }
      expect(audit.rows[0].request_id).toEqual(expect.any(String));
      expect(audit.rows[0].request_id).toBe(audit.rows[1].request_id);
    });

    test("Keep the previous cover when the replacement is not an image", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const existing = await orchestrator.createItemMedia();
      const previous = await orchestrator.createItemMedia({
        item_id: existing.item_id,
        is_cover: true,
      });
      await database.query({
        text: "UPDATE media SET media_type='audio',mime_type='audio/mpeg',width_px=NULL,height_px=NULL WHERE id=$1",
        values: [existing.media_asset_id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ is_cover: true }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "A capa deve ser uma imagem.",
        action: "Selecione uma mídia do tipo imagem para a capa.",
        status_code: 400,
      });
      expect(await itemMedia.findOneById(previous.id)).toEqual(previous);
      expect(await itemMedia.findOneById(existing.id)).toEqual(existing);
      const audit = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_type='item_media' AND entity_id = ANY($1::uuid[]) AND action='update'",
        values: [[existing.id, previous.id]],
      });
      expect(audit.rows).toEqual([]);
    });

    test("Keep one cover when two replacements arrive concurrently", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const previous = await orchestrator.createItemMedia({ is_cover: true });
      const first = await orchestrator.createItemMedia({
        item_id: previous.item_id,
      });
      const second = await orchestrator.createItemMedia({
        item_id: previous.item_id,
      });
      await Promise.all(
        [first, second].map(async (existing) => {
          const response = await fetch(
            `${webserver.origin}/api/v1/item_media/${existing.id}`,
            {
              method: "PATCH",
              headers: {
                Cookie: `session_id=${session.token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ is_cover: true }),
            },
          );
          const responseBody = await response.json();
          expect(response.status).toBe(200);
          expect(responseBody).toEqual({
            ...existing,
            is_cover: true,
            created_at: existing.created_at.toISOString(),
            updated_at: expect.any(String),
          });
        }),
      );
      const links = await itemMedia.listAll({ item_id: previous.item_id });
      const covers = links.filter((link) => link.is_cover);
      expect(covers).toHaveLength(1);
      expect([first.id, second.id]).toContain(covers[0].id);
      expect(links.find((link) => link.id === previous.id)?.is_cover).toBe(
        false,
      );
      const audit = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_type='item_media' AND entity_id = ANY($1::uuid[]) AND action='update'",
        values: [[previous.id, first.id, second.id]],
      });
      expect(audit.rows).toHaveLength(4);
    });

    test("Selecting the same cover again does not change other links", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const existing = await orchestrator.createItemMedia({ is_cover: true });
      const other = await orchestrator.createItemMedia({
        item_id: existing.item_id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ is_cover: true }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...existing,
        is_cover: true,
        created_at: existing.created_at.toISOString(),
        updated_at: expect.any(String),
      });
      expect(await itemMedia.findOneById(other.id)).toEqual(other);
    });

    test("Roll back the cover replacement if writing its audit fails", async () => {
      const { user } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const existing = await orchestrator.createItemMedia();
      const previous = await orchestrator.createItemMedia({
        item_id: existing.item_id,
        is_cover: true,
      });
      await expect(
        itemMedia.update(
          existing.id,
          { is_cover: true },
          {
            actor_type: "user",
            actor_user_id: user.id,
            request_id: "invalid-uuid",
          },
        ),
      ).rejects.toThrow();
      expect(await itemMedia.findOneById(previous.id)).toEqual(previous);
      expect(await itemMedia.findOneById(existing.id)).toEqual(existing);
      const audit = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_type='item_media' AND entity_id = ANY($1::uuid[]) AND action='update'",
        values: [[existing.id, previous.id]],
      });
      expect(audit.rows).toEqual([]);
    });

    test("Reject updating deleted link", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const existing = await orchestrator.createItemMedia();
      await itemMedia.softDelete(existing.id, user.id, "Correção");
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ caption: "Alteração" }),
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
          method: "PATCH",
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
          'Verifique se seu usuário possui a feature "update:item_media".',
        status_code: 403,
      });
    });
  });
});
