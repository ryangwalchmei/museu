import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import collectionItem from "models/core/collection-item";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});
describe("GET /api/v1/collection_items", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access collection items", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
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
        `${webserver.origin}/api/v1/collection_items`,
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
    test("List internal drafts and inactive items with filters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items"],
      });
      const collection = await orchestrator.createACollection();
      const category = await orchestrator.createACategory();
      const parent = await orchestrator.createCollectionItem();
      const existing = await orchestrator.createCollectionItem({
        title: "Filtro exclusivo",
        collection_id: collection.id,
        category_id: category.id,
        parent_item_id: parent.id,
        is_active: false,
      });
      await orchestrator.createCollectionItem({ title: "Filtro exclusivo" });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items?search=Filtro%20exclusivo&collection_id=${collection.id}&category_id=${category.id}&parent_item_id=${parent.id}&publication_status=draft`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([JSON.parse(JSON.stringify(existing))]);
    });
    test("Exclude inactive items when requested", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items"],
      });
      const collection = await orchestrator.createACollection();
      await orchestrator.createCollectionItem({
        collection_id: collection.id,
        is_active: false,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items?collection_id=${collection.id}&include_inactive=false`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([]);
    });
    test("Public listing returns only active publications and safe fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items:public"],
      });
      const collection = await orchestrator.createACollection();
      const existing = await orchestrator.createCollectionItem(
        {
          collection_id: collection.id,
          publication_status: "published",
          internal_notes: "Segredo",
        },
        user.id,
      );
      await orchestrator.createCollectionItem({ collection_id: collection.id });
      await orchestrator.createCollectionItem(
        {
          collection_id: collection.id,
          publication_status: "published",
          is_active: false,
        },
        user.id,
      );
      const deleted = await orchestrator.createCollectionItem(
        { collection_id: collection.id, publication_status: "published" },
        user.id,
      );
      await collectionItem.softDelete(deleted.id, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items?collection_id=${collection.id}&include_inactive=true`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([
        {
          id: existing.id,
          record_code: existing.record_code,
          accession_number: existing.accession_number,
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
        },
      ]);
    });
    test("Reject repeated search parameters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items?search=a&search=b`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Pesquisa de peças inválida.",
        action: "Informe um texto de até 255 caracteres.",
        status_code: 400,
      });
    });
    test("Reject invalid inactive filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items?include_inactive=1`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Filtro de peças inativas inválido.",
        action: "Informe true ou false para include_inactive.",
        status_code: 400,
      });
    });
    test("Reject invalid collection filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items?collection_id=invalid`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo collection_id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });
    test("Reject unknown publication filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items?publication_status=private`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Status de publicação inválido.",
        action: "Informe draft ou published.",
        status_code: 400,
      });
    });
  });
});
