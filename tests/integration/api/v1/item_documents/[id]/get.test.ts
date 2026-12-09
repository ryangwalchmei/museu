import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/item_documents/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item documents", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/00000000-0000-0000-0000-000000000001`,
        { method: "GET", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:item_documents:public".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access item documents", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/00000000-0000-0000-0000-000000000001`,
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
          'Verifique se seu usuário possui a feature "read:item_documents:public".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Read full internal link", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_documents"],
      });
      const link = await orchestrator.createItemDocument({
        notes: "Observação interna",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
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
      expect(responseBody).toEqual(JSON.parse(JSON.stringify(link)));
    });
    test("Read public link without internal notes or audit fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_documents:public"],
      });
      const item = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      const doc = await orchestrator.createDocument({ access_level: "public" });
      const link = await orchestrator.createItemDocument({
        item_id: item.id,
        document_id: doc.id,
        notes: "Segredo",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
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
        id: link.id,
        item_id: item.id,
        document_id: doc.id,
        relationship_type: "reference",
      });
    });
    test("Hide internal documents", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_documents:public"],
      });
      const link = await orchestrator.createItemDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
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
        message: "Vínculo de documento não encontrado.",
        action: "Verifique se o identificador está correto.",
        status_code: 404,
      });
    });
    test("Hide restricted documents", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_documents:public"],
      });
      const item = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      const doc = await orchestrator.createDocument({ access_level: "public" });
      const link = await orchestrator.createItemDocument({
        item_id: item.id,
        document_id: doc.id,
        notes: "Segredo",
      });
      await database.query({
        text: "UPDATE documents SET access_level='restricted' WHERE id=$1",
        values: [link.document_id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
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
        message: "Vínculo de documento não encontrado.",
        action: "Verifique se o identificador está correto.",
        status_code: 404,
      });
    });
    test("Hide withdrawn documents", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_documents:public"],
      });
      const item = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      const doc = await orchestrator.createDocument({ access_level: "public" });
      const link = await orchestrator.createItemDocument({
        item_id: item.id,
        document_id: doc.id,
        notes: "Segredo",
      });
      await database.query({
        text: "UPDATE documents SET access_level='internal' WHERE id=$1",
        values: [link.document_id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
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
        message: "Vínculo de documento não encontrado.",
        action: "Verifique se o identificador está correto.",
        status_code: 404,
      });
    });
    test("Hide unpublished items", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_documents:public"],
      });
      const item = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      const doc = await orchestrator.createDocument({ access_level: "public" });
      const link = await orchestrator.createItemDocument({
        item_id: item.id,
        document_id: doc.id,
        notes: "Segredo",
      });
      await database.query({
        text: "UPDATE collection_items SET publication_status='draft', published_at=null, published_by=null WHERE id=$1",
        values: [link.item_id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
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
        message: "Vínculo de documento não encontrado.",
        action: "Verifique se o identificador está correto.",
        status_code: 404,
      });
    });
    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_documents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/invalid`,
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
  });
});
