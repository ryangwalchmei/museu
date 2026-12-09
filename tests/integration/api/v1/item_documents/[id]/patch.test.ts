import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("PATCH /api/v1/item_documents/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item documents", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/00000000-0000-0000-0000-000000000001`,
        { method: "PATCH", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:item_documents".',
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
          method: "PATCH",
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
          'Verifique se seu usuário possui a feature "update:item_documents".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Update notes and relation while preserving item and document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            relationship_type: "other",
            notes: " Contexto ",
            item_id: randomUUID(),
            document_id: randomUUID(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(link)),
        relationship_type: "other",
        notes: "Contexto",
        updated_at: expect.any(String),
      });
    });
    test("Reject empty update", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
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
    test("Reject relation change on documentary evidence", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_documents"],
      });
      const link = await orchestrator.createItemDocument();
      await orchestrator.createItemMovement(
        { item_id: link.item_id, document_id: link.document_id },
        user.id,
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ relationship_type: "other" }),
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
    test("Reject unknown link", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_documents"],
      });
      const link = { id: randomUUID() };
      const response = await fetch(
        `${webserver.origin}/api/v1/item_documents/${link.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ notes: null }),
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
          method: "PATCH",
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
          'Verifique se seu usuário possui a feature "update:item_documents".',
        status_code: 403,
      });
    });
  });
});
