import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import database from "infra/database";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/item_documents", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item documents", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents`,
        { method: "POST", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:item_documents".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access item documents", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents`,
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
          'Verifique se seu usuário possui a feature "create:item_documents".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Create link with defaults, ignore protected fields and record audit", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_documents"],
      });
      const item = await orchestrator.createCollectionItem();
      const doc = await orchestrator.createDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            document_id: doc.id,
            relationship_type: "reference",
            id: randomUUID(),
            deleted_by: user.id,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        document_id: doc.id,
        relationship_type: "reference",
        notes: null,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
      const audit = await database.query({
        text: "SELECT actor_user_id, action, after_data FROM audit_events WHERE entity_id=$1",
        values: [responseBody.id],
      });
      expect(audit.rows).toEqual([
        { actor_user_id: user.id, action: "create", after_data: responseBody },
      ]);
    });
    test("Reject missing item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_documents"],
      });
      const doc = await orchestrator.createDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: randomUUID(),
            document_id: doc.id,
            relationship_type: "reference",
          }),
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
    });
    test("Reject missing document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_documents"],
      });
      const item = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            document_id: randomUUID(),
            relationship_type: "reference",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Documento inválido.",
        action: "Selecione um documento existente e não excluído.",
        status_code: 400,
      });
    });
    test("Reject invalid relationship", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ ...link, relationship_type: "invalid" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo relationship_type é inválido.",
        action:
          "Informe provenance, acquisition, conservation, reference ou other.",
        status_code: 400,
      });
    });
    test("Reject duplicate relationship", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(link),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          "Este documento já foi vinculado ao item com este tipo de relação.",
        action:
          "Consulte o vínculo existente, inclusive no histórico de exclusões.",
        status_code: 400,
      });
    });
    test("Reject invalid notes", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ ...link, notes: 123 }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo notes é inválido.",
        action: "Informe um texto ou null para notes.",
        status_code: 400,
      });
    });
    test("Reject deleted document", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      await database.query({
        text: "UPDATE documents SET deleted_at=now(), deleted_by=$2 WHERE id=$1",
        values: [link.document_id, user.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ ...link, relationship_type: "other" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Documento inválido.",
        action: "Selecione um documento existente e não excluído.",
        status_code: 400,
      });
    });
    test("Allow distinct relationships for the same document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...link,
            relationship_type: "provenance",
            notes: " Fonte histórica ",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(link)),
        id: expect.any(String),
        relationship_type: "provenance",
        notes: "Fonte histórica",
        created_at: expect.any(String),
        updated_at: expect.any(String),
      });
    });
    test("Read permission does not grant write access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_documents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents`,
        {
          method: "POST",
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
          'Verifique se seu usuário possui a feature "create:item_documents".',
        status_code: 403,
      });
    });
  });
});
