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

describe("PATCH /api/v1/item_media/order", () => {
  describe("Anonymous user", () => {
    test("Should not be able to reorder item media", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ item_id: randomUUID(), ids: [] }),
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
  describe("Default user", () => {
    test("Should not be able to reorder item media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ item_id: randomUUID(), ids: [] }),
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
    test("Save the complete order and audit changes without modifying the cover or other items", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const first = await orchestrator.createItemMedia({
        position: 0,
        is_cover: true,
        caption: "Capa",
      });
      const second = await orchestrator.createItemMedia({
        item_id: first.item_id,
        position: 1,
        alt_text: "Detalhe",
      });
      const other = await orchestrator.createItemMedia({ position: 7 });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: first.item_id,
            ids: [second.id, first.id],
            is_cover: false,
            is_public: true,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([
        {
          ...second,
          position: 0,
          created_at: second.created_at.toISOString(),
          updated_at: expect.any(String),
        },
        {
          ...first,
          position: 1,
          created_at: first.created_at.toISOString(),
          updated_at: expect.any(String),
        },
      ]);
      expect(await itemMedia.findOneById(other.id)).toEqual(other);
      const stored = await itemMedia.listAll({ item_id: first.item_id });
      expect(stored.map((row) => row.id)).toEqual([second.id, first.id]);
      expect(stored[1].is_cover).toBe(true);
      const audit = await database.query({
        text: "SELECT * FROM audit_events WHERE entity_type='item_media' AND entity_id=ANY($1::uuid[]) AND action='update'",
        values: [[first.id, second.id]],
      });
      expect(audit.rows).toHaveLength(2);
      for (const event of audit.rows) {
        expect(event.actor_user_id).toBe(user.id);
        expect(event.before_data.position).toBe(
          event.entity_id === first.id ? 0 : 1,
        );
        expect(event.after_data.position).toBe(
          event.entity_id === first.id ? 1 : 0,
        );
      }
      expect(audit.rows[0].request_id).toEqual(expect.any(String));
      expect(audit.rows[0].request_id).toBe(audit.rows[1].request_id);
    });

    test("Keep unchanged positions and avoid redundant audit events", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const first = await orchestrator.createItemMedia({
        position: 0,
        is_cover: true,
        caption: "Capa",
      });
      const second = await orchestrator.createItemMedia({
        item_id: first.item_id,
        position: 1,
        alt_text: "Detalhe",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: first.item_id,
            ids: [first.id, second.id],
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual(
        [first, second].map((row) => ({
          ...row,
          created_at: row.created_at.toISOString(),
          updated_at: row.updated_at.toISOString(),
        })),
      );
      const audit = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_type='item_media' AND entity_id=ANY($1::uuid[]) AND action='update'",
        values: [[first.id, second.id]],
      });
      expect(audit.rows).toEqual([]);
    });

    test("Reject an incomplete list without changing positions", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const first = await orchestrator.createItemMedia({
        position: 0,
        is_cover: true,
        caption: "Capa",
      });
      const second = await orchestrator.createItemMedia({
        item_id: first.item_id,
        position: 1,
        alt_text: "Detalhe",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ item_id: first.item_id, ids: [second.id] }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          "A lista de mídias do item foi alterada ou contém vínculos inválidos.",
        action:
          "Atualize a lista e envie todos os vínculos ativos deste item, uma única vez.",
        status_code: 400,
      });
      expect(await itemMedia.findOneById(first.id)).toEqual(first);
      const audit = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_type='item_media' AND entity_id=ANY($1::uuid[]) AND action='update'",
        values: [[first.id, second.id]],
      });
      expect(audit.rows).toEqual([]);
    });

    test("Reject links from another item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const first = await orchestrator.createItemMedia({
        position: 0,
        is_cover: true,
        caption: "Capa",
      });
      const second = await orchestrator.createItemMedia({
        item_id: first.item_id,
        position: 1,
        alt_text: "Detalhe",
      });
      const other = await orchestrator.createItemMedia();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: first.item_id,
            ids: [second.id, other.id],
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          "A lista de mídias do item foi alterada ou contém vínculos inválidos.",
        action:
          "Atualize a lista e envie todos os vínculos ativos deste item, uma única vez.",
        status_code: 400,
      });
      expect(await itemMedia.findOneById(first.id)).toEqual(first);
      const audit = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_type='item_media' AND entity_id=ANY($1::uuid[]) AND action='update'",
        values: [[first.id, second.id]],
      });
      expect(audit.rows).toEqual([]);
    });

    test("Reject repeated links", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const first = await orchestrator.createItemMedia({
        position: 0,
        is_cover: true,
        caption: "Capa",
      });
      const second = await orchestrator.createItemMedia({
        item_id: first.item_id,
        position: 1,
        alt_text: "Detalhe",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: first.item_id,
            ids: [first.id, first.id],
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "A ordem contém vínculos repetidos.",
        action: "Informe cada vínculo uma única vez.",
        status_code: 400,
      });
      expect(await itemMedia.findOneById(first.id)).toEqual(first);
      const audit = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_type='item_media' AND entity_id=ANY($1::uuid[]) AND action='update'",
        values: [[first.id, second.id]],
      });
      expect(audit.rows).toEqual([]);
    });

    test("Reject a deleted link in the submitted list", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const first = await orchestrator.createItemMedia({
        position: 0,
        is_cover: true,
        caption: "Capa",
      });
      const second = await orchestrator.createItemMedia({
        item_id: first.item_id,
        position: 1,
        alt_text: "Detalhe",
      });
      await itemMedia.softDelete(second.id, user.id, "Correção");
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: first.item_id,
            ids: [second.id, first.id],
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          "A lista de mídias do item foi alterada ou contém vínculos inválidos.",
        action:
          "Atualize a lista e envie todos os vínculos ativos deste item, uma única vez.",
        status_code: 400,
      });
      expect(await itemMedia.findOneById(first.id)).toEqual(first);
      const audit = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_type='item_media' AND entity_id=ANY($1::uuid[]) AND action='update'",
        values: [[first.id, second.id]],
      });
      expect(audit.rows).toEqual([]);
    });

    test("Reject stale lists after a new link is added", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const first = await orchestrator.createItemMedia({
        position: 0,
        is_cover: true,
        caption: "Capa",
      });
      const second = await orchestrator.createItemMedia({
        item_id: first.item_id,
        position: 1,
        alt_text: "Detalhe",
      });
      await orchestrator.createItemMedia({ item_id: first.item_id });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: first.item_id,
            ids: [second.id, first.id],
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          "A lista de mídias do item foi alterada ou contém vínculos inválidos.",
        action:
          "Atualize a lista e envie todos os vínculos ativos deste item, uma única vez.",
        status_code: 400,
      });
      expect(await itemMedia.findOneById(first.id)).toEqual(first);
      const audit = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_type='item_media' AND entity_id=ANY($1::uuid[]) AND action='update'",
        values: [[first.id, second.id]],
      });
      expect(audit.rows).toEqual([]);
    });

    test("Reject missing ids", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const first = await orchestrator.createItemMedia({
        position: 0,
        is_cover: true,
        caption: "Capa",
      });
      const second = await orchestrator.createItemMedia({
        item_id: first.item_id,
        position: 1,
        alt_text: "Detalhe",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ item_id: first.item_id }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "A ordem das mídias é inválida.",
        action: "Informe ids como uma lista de identificadores dos vínculos.",
        status_code: 400,
      });
      expect(await itemMedia.findOneById(first.id)).toEqual(first);
      const audit = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_type='item_media' AND entity_id=ANY($1::uuid[]) AND action='update'",
        values: [[first.id, second.id]],
      });
      expect(audit.rows).toEqual([]);
    });

    test("Reject invalid link IDs", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const first = await orchestrator.createItemMedia({
        position: 0,
        is_cover: true,
        caption: "Capa",
      });
      const second = await orchestrator.createItemMedia({
        item_id: first.item_id,
        position: 1,
        alt_text: "Detalhe",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ item_id: first.item_id, ids: ["invalid"] }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo ids é inválido.",
        action: "Informe um UUID válido para ids.",
        status_code: 400,
      });
      expect(await itemMedia.findOneById(first.id)).toEqual(first);
      const audit = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_type='item_media' AND entity_id=ANY($1::uuid[]) AND action='update'",
        values: [[first.id, second.id]],
      });
      expect(audit.rows).toEqual([]);
    });

    test("Reject invalid item ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const first = await orchestrator.createItemMedia({
        position: 0,
        is_cover: true,
        caption: "Capa",
      });
      const second = await orchestrator.createItemMedia({
        item_id: first.item_id,
        position: 1,
        alt_text: "Detalhe",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ item_id: "invalid", ids: [] }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo item_id é inválido.",
        action: "Informe um UUID válido para item_id.",
        status_code: 400,
      });
      expect(await itemMedia.findOneById(first.id)).toEqual(first);
      const audit = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_type='item_media' AND entity_id=ANY($1::uuid[]) AND action='update'",
        values: [[first.id, second.id]],
      });
      expect(audit.rows).toEqual([]);
    });

    test("Reject a nonexistent item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const first = await orchestrator.createItemMedia({
        position: 0,
        is_cover: true,
        caption: "Capa",
      });
      const second = await orchestrator.createItemMedia({
        item_id: first.item_id,
        position: 1,
        alt_text: "Detalhe",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ item_id: randomUUID(), ids: [] }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Item do acervo inválido.",
        action: "Selecione um item existente e não excluído.",
        status_code: 400,
      });
      expect(await itemMedia.findOneById(first.id)).toEqual(first);
      const audit = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_type='item_media' AND entity_id=ANY($1::uuid[]) AND action='update'",
        values: [[first.id, second.id]],
      });
      expect(audit.rows).toEqual([]);
    });

    test("Accept an empty order for an item with no linked media", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const item = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ item_id: item.id, ids: [] }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([]);
    });

    test("Save concurrent reorder requests without interleaving positions", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const first = await orchestrator.createItemMedia({
        position: 0,
        is_cover: true,
        caption: "Capa",
      });
      const second = await orchestrator.createItemMedia({
        item_id: first.item_id,
        position: 1,
        alt_text: "Detalhe",
      });
      const third = await orchestrator.createItemMedia({
        item_id: first.item_id,
        position: 2,
      });
      const orders = [
        [second, third, first],
        [third, first, second],
      ];
      await Promise.all(
        orders.map(async (order) => {
          const response = await fetch(
            `${webserver.origin}/api/v1/item_media/order`,
            {
              method: "PATCH",
              headers: {
                Cookie: `session_id=${session.token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                item_id: first.item_id,
                ids: order.map((row) => row.id),
              }),
            },
          );
          const responseBody = await response.json();
          expect(response.status).toBe(200);
          expect(responseBody).toEqual(
            order.map((row, position) => ({
              ...row,
              position,
              created_at: row.created_at.toISOString(),
              updated_at: expect.any(String),
            })),
          );
        }),
      );
      const stored = await itemMedia.listAll({ item_id: first.item_id });
      expect(stored.map((row) => row.position)).toEqual([0, 1, 2]);
      expect(orders.map((order) => order.map((row) => row.id))).toContainEqual(
        stored.map((row) => row.id),
      );
    });

    test("Roll back positions when audit recording fails", async () => {
      const { user } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_media"],
      });
      const first = await orchestrator.createItemMedia({
        position: 0,
        is_cover: true,
        caption: "Capa",
      });
      const second = await orchestrator.createItemMedia({
        item_id: first.item_id,
        position: 1,
        alt_text: "Detalhe",
      });
      await expect(
        itemMedia.reorder(
          { item_id: first.item_id, ids: [second.id, first.id] },
          { actor_type: "user", actor_user_id: user.id, request_id: "invalid" },
        ),
      ).rejects.toThrow();
      expect(await itemMedia.findOneById(first.id)).toEqual(first);
      expect(await itemMedia.findOneById(second.id)).toEqual(second);
    });

    test("read:item_media does not grant permission to reorder", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_media"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ item_id: randomUUID(), ids: [] }),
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

    test("create:item_media does not grant permission to reorder", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_media"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_media/order`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ item_id: randomUUID(), ids: [] }),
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
