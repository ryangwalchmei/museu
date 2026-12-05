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
describe("PATCH /api/v1/collection_items/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access collection items", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/00000000-0000-0000-0000-000000000000`,
        { method: "PATCH", headers: {} },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:collection_items".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access collection items", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/00000000-0000-0000-0000-000000000000`,
        { method: "PATCH", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:collection_items".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Read permission does not grant update access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Negado" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:collection_items".',
        status_code: 403,
      });
    });
    test("Update selected fields and clear optional fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem({
        description: "Descrição",
        production_start_year: 1900,
        production_end_year: 2000,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: " Novo título ",
            description: null,
            production_start_year: null,
            internal_notes: "Reservado",
            id: randomUUID(),
            deleted_at: "2020-01-01",
            published_by: randomUUID(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(existing)),
        title: "Novo título",
        description: null,
        production_start_year: null,
        internal_notes: "Reservado",
        updated_at: expect.any(String),
      });
    });
    test("Publish, return to draft and republish while preserving the publication history", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            publication_status: "published",
            is_featured: true,
            published_by: randomUUID(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(existing)),
        publication_status: "published",
        is_featured: true,
        published_at: expect.any(String),
        published_by: user.id,
        updated_at: expect.any(String),
      });
      const edited = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Título revisado" }),
        },
      );
      const editedBody = await edited.json();
      expect(edited.status).toBe(200);
      expect(editedBody).toEqual({
        ...responseBody,
        title: "Título revisado",
        updated_at: expect.any(String),
      });
      const draft = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            publication_status: "draft",
            is_featured: false,
          }),
        },
      );
      const draftBody = await draft.json();
      expect(draft.status).toBe(200);
      expect(draftBody).toEqual({
        ...editedBody,
        publication_status: "draft",
        is_featured: false,
        published_at: null,
        published_by: null,
        updated_at: expect.any(String),
      });
      const republished = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ publication_status: "published" }),
        },
      );
      const republishedBody = await republished.json();
      expect(republished.status).toBe(200);
      expect(republishedBody).toEqual({
        ...draftBody,
        publication_status: "published",
        published_at: expect.any(String),
        published_by: user.id,
        updated_at: expect.any(String),
      });
      const events = await database.query({
        text: "SELECT previous_status, publication_status, changed_by FROM collection_item_publication_events WHERE collection_item_id = $1 ORDER BY created_at",
        values: [existing.id],
      });
      expect(events.rows).toEqual([
        {
          previous_status: "draft",
          publication_status: "published",
          changed_by: user.id,
        },
        {
          previous_status: "published",
          publication_status: "draft",
          changed_by: user.id,
        },
        {
          previous_status: "draft",
          publication_status: "published",
          changed_by: user.id,
        },
      ]);
    });
    test("Reject an empty update", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem({
        production_end_year: 2000,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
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
    test("Reject formal deaccession through updates", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem({
        production_end_year: 2000,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ accession_status: "deaccessioned" }),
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
    test("Validate the merged production interval", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem({
        production_end_year: 2000,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ production_start_year: 2100 }),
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
    test("Reject self parenting", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem({
        production_end_year: 2000,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ parent_item_id: existing.id }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "A hierarquia do item contém um ciclo.",
        action:
          "Selecione um item superior que não seja o próprio item nem um descendente.",
        status_code: 400,
      });
    });
    test("Reject a descendant as parent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem();
      const child = await orchestrator.createCollectionItem({
        parent_item_id: existing.id,
      });
      const grandchild = await orchestrator.createCollectionItem({
        parent_item_id: child.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ parent_item_id: grandchild.id }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "A hierarquia do item contém um ciclo.",
        action:
          "Selecione um item superior que não seja o próprio item nem um descendente.",
        status_code: 400,
      });
    });
    test("Reject updates to deleted items", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem();
      await collectionItem.softDelete(
        existing.id,
        user.id,
        "Exclusão de teste",
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Alterado" }),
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
    test("Reject simultaneous reparenting that would form a cycle", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const first = await orchestrator.createCollectionItem();
      const second = await orchestrator.createCollectionItem();
      const [firstResponse, secondResponse] = await Promise.all([
        fetch(`${webserver.origin}/api/v1/collection_items/${first.id}`, {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ parent_item_id: second.id }),
        }),
        fetch(`${webserver.origin}/api/v1/collection_items/${second.id}`, {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ parent_item_id: first.id }),
        }),
      ]);
      const firstBody = await firstResponse.json();
      const secondBody = await secondResponse.json();
      expect([firstResponse.status, secondResponse.status].sort()).toEqual([
        200, 400,
      ]);
      const succeeded = firstResponse.status === 200 ? firstBody : secondBody;
      const rejected = firstResponse.status === 400 ? firstBody : secondBody;
      const original = firstResponse.status === 200 ? first : second;
      const parent = firstResponse.status === 200 ? second : first;
      expect(succeeded).toEqual({
        ...JSON.parse(JSON.stringify(original)),
        parent_item_id: parent.id,
        updated_at: expect.any(String),
      });
      expect(rejected).toEqual({
        name: "ValidationError",
        message: "A hierarquia do item contém um ciclo.",
        action:
          "Selecione um item superior que não seja o próprio item nem um descendente.",
        status_code: 400,
      });
      expect(
        (await collectionItem.findOneById(parent.id)).parent_item_id,
      ).toBeNull();
    });
    test("Mark an item as accessioned without an accession number", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ accession_status: "accessioned" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(existing)),
        accession_status: "accessioned",
        updated_at: expect.any(String),
      });
      expect(
        (await collectionItem.findOneById(existing.id)).accession_status,
      ).toBe("accessioned");
    });
    test("Reject returning a featured item to draft without removing its highlight", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem(
        { publication_status: "published", is_featured: true },
        user.id,
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ publication_status: "draft" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Destaque exige publicação.",
        action: "Publique o item ou remova o destaque.",
        status_code: 400,
      });
      expect(await collectionItem.findOneById(existing.id)).toEqual(existing);
    });
    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/invalid`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Alterado" }),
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
    test("Keep the record code unchanged when updating other fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: "Título atualizado",
            record_code: "MF-999999",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(existing)),
        title: "Título atualizado",
        updated_at: expect.any(String),
      });
      expect((await collectionItem.findOneById(existing.id)).record_code).toBe(
        existing.record_code,
      );
    });

    test("Reject an update containing only the permanent record code", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const existing = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ record_code: "ALTERADO" }),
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
      expect(await collectionItem.findOneById(existing.id)).toEqual(existing);
    });
  });
});
