import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";
import database from "infra/database";
import auditEvent from "models/audit-event";
beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});
describe("POST /api/v1/acquisition_items", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access acquisition items", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:acquisition_items".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access acquisition items", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items`,
        {
          method: "POST",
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
          'Verifique se seu usuário possui a feature "create:acquisition_items".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Create a complete link with server-owned authorship", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisition_items"],
      });
      const acquisition = await orchestrator.createAcquisition();
      const catalogItem = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            acquisition_id: acquisition.id,
            item_id: catalogItem.id,
            accessioned_on: "2026-01-02",
            notes: " Teste ",
            created_by: acquisition.created_by,
            voided_at: "2026-01-01",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        acquisition_id: acquisition.id,
        item_id: catalogItem.id,
        entry_item_id: null,
        accessioned_on: "2026-01-02",
        notes: "Teste",
        created_by: user.id,
        updated_by: user.id,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        voided_at: null,
        voided_by: null,
        void_reason: null,
        supersedes_id: null,
      });
      const events = await auditEvent.listAll({
        request_id: response.headers.get("x-request-id")!,
      });
      expect(events).toHaveLength(1);
      expect(events[0].action).toBe("create");
      expect(events[0].actor_user_id).toBe(user.id);
    });
    test("Link a pending entry for the same item", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisition_items"],
      });
      const acquisition = await orchestrator.createAcquisition();
      const catalogItem = await orchestrator.createCollectionItem();
      const entry = await orchestrator.createEntryItem({
        item_id: catalogItem.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            acquisition_id: acquisition.id,
            item_id: catalogItem.id,
            entry_item_id: entry.id,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        acquisition_id: acquisition.id,
        item_id: catalogItem.id,
        entry_item_id: entry.id,
        accessioned_on: null,
        notes: null,
        created_by: user.id,
        updated_by: user.id,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        voided_at: null,
        voided_by: null,
        void_reason: null,
        supersedes_id: null,
      });
    });
    test("Reject invalid item ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisition_items"],
      });
      const acquisition = await orchestrator.createAcquisition();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            acquisition_id: acquisition.id,
            item_id: "invalid",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo item_id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });
    test("Reject impossible accession date", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisition_items"],
      });
      const acquisition = await orchestrator.createAcquisition();
      const catalogItem = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            acquisition_id: acquisition.id,
            item_id: catalogItem.id,
            accessioned_on: "2026-02-30",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo accessioned_on é inválido.",
        action: "Informe uma data válida no formato AAAA-MM-DD.",
        status_code: 400,
      });
    });
    test("Reject an entry for another item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisition_items"],
      });
      const acquisition = await orchestrator.createAcquisition();
      const catalogItem = await orchestrator.createCollectionItem();
      const entry = await orchestrator.createEntryItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            acquisition_id: acquisition.id,
            item_id: catalogItem.id,
            entry_item_id: entry.id,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo entry_item_id é inválido.",
        action:
          "Selecione um vínculo pendente, não invalidado e do mesmo item, em uma entrada em rascunho ou aberta.",
        status_code: 400,
      });
    });
    test("Reject duplicate active link", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisition_items"],
      });
      const acquisition = await orchestrator.createAcquisition();
      const catalogItem = await orchestrator.createCollectionItem();
      await orchestrator.createAcquisitionItem({
        acquisition_id: acquisition.id,
        item_id: catalogItem.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            acquisition_id: acquisition.id,
            item_id: catalogItem.id,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo item_id é inválido.",
        action: "Este item já possui um vínculo válido nesta aquisição.",
        status_code: 400,
      });
    });
    test("Reject inactive item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisition_items"],
      });
      const acquisition = await orchestrator.createAcquisition();
      const catalogItem = await orchestrator.createCollectionItem();
      await database.query({
        text: "UPDATE collection_items SET is_active=false WHERE id=$1",
        values: [catalogItem.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            acquisition_id: acquisition.id,
            item_id: catalogItem.id,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo item_id é inválido.",
        action:
          "Selecione um item ativo, não excluído e ainda não incorporado.",
        status_code: 400,
      });
    });
    test("Reject already incorporated item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:acquisition_items"],
      });
      const acquisition = await orchestrator.createAcquisition();
      const catalogItem = await orchestrator.createCollectionItem();
      await database.query({
        text: "UPDATE collection_items SET accession_status='accessioned' WHERE id=$1",
        values: [catalogItem.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisition_items`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            acquisition_id: acquisition.id,
            item_id: catalogItem.id,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo item_id é inválido.",
        action:
          "Selecione um item ativo, não excluído e ainda não incorporado.",
        status_code: 400,
      });
    });
  });
});
