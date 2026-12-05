import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import webserver from "infra/webserver";
import collectionItem from "models/core/collection-item";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});
describe("GET /api/v1/collection_items/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access collection items", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/00000000-0000-0000-0000-000000000000`,
        { method: "GET", headers: {} },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:collection_items:public".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access collection items", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/00000000-0000-0000-0000-000000000000`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:collection_items:public".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Read the complete internal record including notes", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem({
        internal_notes: "Restrito",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual(JSON.parse(JSON.stringify(existing)));
    });
    test("Read a public item without administrative fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items:public"],
      });
      const existing = await orchestrator.createCollectionItem(
        {
          publication_status: "published",
          internal_notes: "Segredo",
          is_featured: true,
        },
        user.id,
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: existing.id,
        record_code: existing.record_code,
        collection_id: existing.collection_id,
        category_id: existing.category_id,
        title: existing.title,
        object_name: existing.object_name,
        description: existing.description,
        historical_context: existing.historical_context,
        provenance_summary: existing.provenance_summary,
        production_start_year: existing.production_start_year,
        production_end_year: existing.production_end_year,
        production_date_description: existing.production_date_description,
        production_place: existing.production_place,
        inscriptions: existing.inscriptions,
        is_featured: existing.is_featured,
        published_at: existing.published_at!.toISOString(),
      });
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });
    test("Hide drafts from public readers", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items:public"],
      });
      const existing = await orchestrator.createCollectionItem({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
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
    test("Hide inactive publications from public readers", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items:public"],
      });
      const existing = await orchestrator.createCollectionItem(
        { publication_status: "published", is_active: false },
        user.id,
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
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
    test("Hide deleted publications from public readers", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items:public"],
      });
      const existing = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      await collectionItem.softDelete(
        existing.id,
        user.id,
        "Exclusão de teste",
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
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
    test("Return not found for an unknown item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${randomUUID()}`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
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
    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/invalid`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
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
