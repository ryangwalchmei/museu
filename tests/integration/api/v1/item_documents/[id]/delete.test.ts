import acquisition from "models/core/acquisition";
import entryRecord from "models/core/entry-record";
import entryItem from "models/core/entry-item";
import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("DELETE /api/v1/item_documents/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item documents", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/00000000-0000-0000-0000-000000000001`,
        { method: "DELETE", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "delete:item_documents".',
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
          method: "DELETE",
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
          'Verifique se seu usuário possui a feature "delete:item_documents".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Soft delete with audit and preserve document", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Vínculo incorreto" }),
        },
      );
      expect(response.status).toBe(204);
      expect(await response.text()).toBe("");
      const result = await database.query({
        text: "SELECT deleted_by, deleted_at FROM item_documents WHERE id=$1",
        values: [link.id],
      });
      expect(result.rows).toEqual([
        { deleted_by: user.id, deleted_at: expect.any(Date) },
      ]);
      const doc = await database.query({
        text: "SELECT deleted_at FROM documents WHERE id=$1",
        values: [link.document_id],
      });
      expect(doc.rows).toEqual([{ deleted_at: null }]);
      const audit = await database.query({
        text: "SELECT action, reason, actor_user_id FROM audit_events WHERE entity_id=$1 AND action='soft_delete'",
        values: [link.id],
      });
      expect(audit.rows).toEqual([
        {
          action: "soft_delete",
          reason: "Vínculo incorreto",
          actor_user_id: user.id,
        },
      ]);
    });
    test("Reject missing justification", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
        {
          method: "DELETE",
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
        message: "Justificativa obrigatória.",
        action: "Informe o motivo da operação.",
        status_code: 400,
      });
    });
    test("Protect evidence of item movements", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      await orchestrator.createItemMovement(
        { item_id: link.item_id, document_id: link.document_id },
        user.id,
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Remover" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Este vínculo comprova um procedimento do item.",
        action:
          "Preserve o vínculo e o tipo de relação para consulta histórica.",
        status_code: 400,
      });
    });
    test("Reject repeated deletion with JSON not found response", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      await database.query({
        text: "UPDATE item_documents SET deleted_at=now(),deleted_by=$2 WHERE id=$1",
        values: [link.id, user.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Remover" }),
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
    test("Read permission does not grant write access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
        {
          method: "DELETE",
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
          'Verifique se seu usuário possui a feature "delete:item_documents".',
        status_code: 403,
      });
    });
    test("Protect approved acquisition evidence", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      const procedure = await orchestrator.createAcquisition(
        { title_document_id: link.document_id },
        user.id,
      );
      await orchestrator.createAcquisitionItem(
        { acquisition_id: procedure.id, item_id: link.item_id },
        user.id,
      );
      await acquisition.approve(procedure.id, {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Remover" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Este vínculo comprova um procedimento do item.",
        action:
          "Preserve o vínculo e o tipo de relação para consulta histórica.",
        status_code: 400,
      });
      const unchanged = await database.query({
        text: "SELECT deleted_at FROM item_documents WHERE id=$1",
        values: [link.id],
      });
      expect(unchanged.rows).toEqual([{ deleted_at: null }]);
    });
    test("Protect received entry receipt", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      const procedure = await orchestrator.createEntryRecord({
        receipt_document_id: link.document_id,
      });
      await orchestrator.createEntryItem(
        { entry_id: procedure.id, item_id: link.item_id },
        user.id,
      );
      await entryRecord.receive(
        procedure.id,
        new Date(Date.now() - 1000).toISOString(),
        { actor_type: "user", actor_user_id: user.id },
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Remover" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Este vínculo comprova um procedimento do item.",
        action:
          "Preserve o vínculo e o tipo de relação para consulta histórica.",
        status_code: 400,
      });
      const unchanged = await database.query({
        text: "SELECT deleted_at FROM item_documents WHERE id=$1",
        values: [link.id],
      });
      expect(unchanged.rows).toEqual([{ deleted_at: null }]);
    });
    test("Protect entry resolution document", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      const procedure = await orchestrator.createEntryRecord();
      const entry = await orchestrator.createEntryItem(
        { entry_id: procedure.id, item_id: link.item_id },
        user.id,
      );
      await entryRecord.receive(
        procedure.id,
        new Date(Date.now() - 2000).toISOString(),
        { actor_type: "user", actor_user_id: user.id },
      );
      await entryItem.resolve(
        entry.id,
        {
          outcome: "returned",
          resolved_at: new Date(Date.now() - 1000).toISOString(),
          resolution_document_id: link.document_id,
        },
        { actor_type: "user", actor_user_id: user.id },
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Remover" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Este vínculo comprova um procedimento do item.",
        action:
          "Preserve o vínculo e o tipo de relação para consulta histórica.",
        status_code: 400,
      });
      const unchanged = await database.query({
        text: "SELECT deleted_at FROM item_documents WHERE id=$1",
        values: [link.id],
      });
      expect(unchanged.rows).toEqual([{ deleted_at: null }]);
    });
  });
});
