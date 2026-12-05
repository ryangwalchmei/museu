import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import collectionItem from "models/core/collection-item";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});
describe("DELETE /api/v1/collection_items/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access collection items", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/00000000-0000-0000-0000-000000000000`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {},
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "delete:collection_items".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access collection items", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/00000000-0000-0000-0000-000000000000`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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
          'Verifique se seu usuário possui a feature "delete:collection_items".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Reject deletion without a reason and preserve the record", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: " " }),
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
      expect(await collectionItem.findOneById(existing.id)).toEqual(existing);
    });

    test("Soft delete and record the responsible user without deaccessioning", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem(
        {
          publication_status: "published",
          is_featured: true,
          accession_status: "accessioned",
        },
        user.id,
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.text();
      expect(response.status).toBe(204);
      expect(responseBody).toEqual("");
      const result = await database.query({
        text: "SELECT * FROM collection_items WHERE id = $1",
        values: [existing.id],
      });
      expect(result.rows[0]).toEqual({
        ...existing,
        is_active: false,
        is_featured: false,
        deleted_at: expect.any(Date),
        deleted_by: user.id,
        updated_at: expect.any(Date),
      });
      const events = await database.query({
        text: "SELECT * FROM collection_item_publication_events WHERE collection_item_id = $1",
        values: [existing.id],
      });
      expect(events.rows).toEqual([
        {
          id: expect.any(String),
          collection_item_id: existing.id,
          previous_status: "draft",
          publication_status: "published",
          changed_by: user.id,
          created_at: expect.any(Date),
        },
      ]);
    });
    test("Read permission does not grant delete access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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
          'Verifique se seu usuário possui a feature "delete:collection_items".',
        status_code: 403,
      });
    });
    test("Reject repeated deletion with a complete error body", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem();
      const first = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const firstBody = await first.text();
      expect(first.status).toBe(204);
      expect(firstBody).toEqual("");
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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
        message: "Item do acervo não encontrado.",
        action: "Verifique se o identificador do item está correto.",
        status_code: 404,
      });
    });
    test("Reject deleting a parent with nondeleted components", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem();
      await orchestrator.createCollectionItem({
        parent_item_id: existing.id,
        is_active: false,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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
        message: "O item possui componentes vinculados.",
        action:
          "Remova ou altere os vínculos dos componentes antes de excluir o item.",
        status_code: 400,
      });
    });
    test("Allow deleting a parent after deleting its components", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem();
      const child = await orchestrator.createCollectionItem({
        parent_item_id: existing.id,
      });
      await collectionItem.softDelete(child.id, user.id, "Exclusão de teste");
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.text();
      expect(response.status).toBe(204);
      expect(responseBody).toEqual("");
    });
    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/invalid`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });
  });
});
