import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import database from "infra/database";
import webserver from "infra/webserver";
import collectionItem from "models/core/collection-item";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});
describe("POST /api/v1/collection_items", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access collection items", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        { method: "POST", headers: {} },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:collection_items".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access collection items", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:collection_items".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Create a draft with the complete default response", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ record_code: " ITEM-001 ", title: " Peça " }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        record_code: "ITEM-001",
        title: "Peça",
        accession_number: null,
        collection_id: null,
        category_id: null,
        parent_item_id: null,
        object_name: null,
        description: null,
        historical_context: null,
        provenance_summary: null,
        production_start_year: null,
        production_end_year: null,
        production_date_description: null,
        production_place: null,
        inscriptions: null,
        cataloguing_status: "minimal",
        accession_status: "not_accessioned",
        publication_status: "draft",
        is_featured: false,
        internal_notes: null,
        is_active: true,
        published_at: null,
        published_by: null,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });
    test("Read permission does not grant create access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ record_code: "DENIED", title: "Peça" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:collection_items".',
        status_code: 403,
      });
    });
    test("Create a published item with all fields and the authenticated publisher", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const collection = await orchestrator.createACollection();
      const category = await orchestrator.createACategory();
      const parent = await orchestrator.createCollectionItem();
      const input = {
        record_code: "COMPLETE",
        title: "Cerâmica",
        accession_number: "INC-001",
        collection_id: collection.id,
        category_id: category.id,
        parent_item_id: parent.id,
        object_name: "Vaso",
        description: "Descrição",
        historical_context: "Contexto",
        provenance_summary: "Procedência",
        production_start_year: -200,
        production_end_year: -100,
        production_date_description: "Século II a.C.",
        production_place: "Ceará",
        inscriptions: "Inscrição",
        cataloguing_status: "reviewed",
        accession_status: "accessioned",
        publication_status: "published",
        is_featured: true,
        internal_notes: "Nota restrita",
        is_active: true,
      };
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...input,
            id: randomUUID(),
            published_by: randomUUID(),
            published_at: "1900-01-01",
            deleted_at: "2020-01-01",
            deleted_by: randomUUID(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        ...input,
        id: expect.any(String),
        published_at: expect.any(String),
        published_by: user.id,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
      const events = await database.query({
        text: "SELECT * FROM collection_item_publication_events WHERE collection_item_id = $1",
        values: [responseBody.id],
      });
      expect(events.rows).toEqual([
        {
          id: expect.any(String),
          collection_item_id: responseBody.id,
          previous_status: "draft",
          publication_status: "published",
          changed_by: user.id,
          created_at: expect.any(Date),
        },
      ]);
    });
    test("Require record code", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Peça" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo record_code é inválido.",
        action: "Informe um texto entre 1 e 50 caracteres.",
        status_code: 400,
      });
    });
    test("Require title", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ record_code: randomUUID() }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo title é inválido.",
        action: "Informe um texto entre 1 e 255 caracteres.",
        status_code: 400,
      });
    });
    test("Reject an oversized title", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            record_code: randomUUID(),
            title: "a".repeat(256),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo title é inválido.",
        action: "Informe um texto entre 1 e 255 caracteres.",
        status_code: 400,
      });
    });
    test("Reject reversed production years", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            record_code: randomUUID(),
            title: "Peça",
            production_start_year: 2000,
            production_end_year: 1900,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Intervalo de produção inválido.",
        action: "O ano inicial deve ser menor ou igual ao ano final.",
        status_code: 400,
      });
    });
    test("Reject fractional years", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            record_code: randomUUID(),
            title: "Peça",
            production_start_year: 1.5,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo production_start_year é inválido.",
        action: "Informe um ano inteiro válido ou null.",
        status_code: 400,
      });
    });
    test("Reject unknown cataloguing status", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            record_code: randomUUID(),
            title: "Peça",
            cataloguing_status: "unknown",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo cataloguing_status é inválido.",
        action: "Informe minimal ou in_progress ou reviewed.",
        status_code: 400,
      });
    });
    test("Reject formal deaccession through creation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            record_code: randomUUID(),
            title: "Peça",
            accession_status: "deaccessioned",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo accession_status é inválido.",
        action: "Informe not_accessioned ou accessioned.",
        status_code: 400,
      });
    });
    test("Require accession number when accessioned", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            record_code: randomUUID(),
            title: "Peça",
            accession_status: "accessioned",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Número de incorporação obrigatório.",
        action: "Informe accession_number para uma peça incorporada.",
        status_code: 400,
      });
    });
    test("Reject featured drafts", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            record_code: randomUUID(),
            title: "Peça",
            is_featured: true,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Destaque exige publicação.",
        action: "Publique a peça ou remova o destaque.",
        status_code: 400,
      });
    });
    test("Reject boolean strings", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            record_code: randomUUID(),
            title: "Peça",
            is_active: "true",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo is_active é inválido.",
        action: "Informe true ou false.",
        status_code: 400,
      });
    });
    test("Reject missing collection", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            record_code: randomUUID(),
            title: "Peça",
            collection_id: randomUUID(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          "O campo collection_id referencia um registro inexistente ou excluído.",
        action: "Selecione um registro existente.",
        status_code: 400,
      });
    });
    test("Reject missing category", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            record_code: randomUUID(),
            title: "Peça",
            category_id: randomUUID(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          "O campo category_id referencia um registro inexistente ou excluído.",
        action: "Selecione um registro existente.",
        status_code: 400,
      });
    });
    test("Reject missing parent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            record_code: randomUUID(),
            title: "Peça",
            parent_item_id: randomUUID(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          "O campo parent_item_id referencia um registro inexistente ou excluído.",
        action: "Selecione um registro existente.",
        status_code: 400,
      });
    });
    test("Keep record_code reserved after logical deletion", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem({
        record_code: "Reserved-record_code",
      });
      await collectionItem.softDelete(existing.id, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            record_code: " reserved-record_code ",
            title: "Peça",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo record_code já está em uso.",
        action:
          "Informe um código diferente. Códigos de peças excluídas permanecem reservados.",
        status_code: 400,
      });
    });
    test("Keep accession_number reserved after logical deletion", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem({
        accession_number: "Reserved-accession_number",
      });
      await collectionItem.softDelete(existing.id, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            record_code: randomUUID(),
            title: "Peça",
            accession_number: " reserved-accession_number ",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo accession_number já está em uso.",
        action:
          "Informe um código diferente. Códigos de peças excluídas permanecem reservados.",
        status_code: 400,
      });
    });
    test("Reject duplicate record codes submitted simultaneously", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const input = { record_code: "CONCURRENT", title: "Peça concorrente" };
      const [firstResponse, secondResponse] = await Promise.all([
        fetch(`${webserver.origin}/api/v1/collection_items`, {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(input),
        }),
        fetch(`${webserver.origin}/api/v1/collection_items`, {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(input),
        }),
      ]);
      const firstBody = await firstResponse.json();
      const secondBody = await secondResponse.json();
      expect([firstResponse.status, secondResponse.status].sort()).toEqual([
        201, 400,
      ]);
      const created = firstResponse.status === 201 ? firstBody : secondBody;
      const rejected = firstResponse.status === 400 ? firstBody : secondBody;
      const stored = await collectionItem.findOneById(created.id);
      expect(created).toEqual(JSON.parse(JSON.stringify(stored)));
      expect(stored.record_code).toBe(input.record_code);
      expect(rejected).toEqual({
        name: "ValidationError",
        message: "O campo record_code já está em uso.",
        action:
          "Informe um código diferente. Códigos de peças excluídas permanecem reservados.",
        status_code: 400,
      });
      const records = await database.query({
        text: "SELECT id FROM collection_items WHERE record_code = $1",
        values: [input.record_code],
      });
      expect(records.rows).toEqual([{ id: created.id }]);
    });
    test("Reject a logically deleted parent", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:collection_items"],
      });
      const parent = await orchestrator.createCollectionItem();
      await collectionItem.softDelete(parent.id, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            record_code: randomUUID(),
            title: "Componente",
            parent_item_id: parent.id,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          "O campo parent_item_id referencia um registro inexistente ou excluído.",
        action: "Selecione um registro existente.",
        status_code: 400,
      });
    });
  });
});
