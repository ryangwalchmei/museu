import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import webserver from "infra/webserver";
import itemIdentifier from "models/core/item-identifier";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("PATCH /api/v1/item_identifiers/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item identifiers", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/00000000-0000-0000-0000-000000000000`,
        { method: "PATCH", headers: {} },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:item_identifiers".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access item identifiers", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/00000000-0000-0000-0000-000000000000`,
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
          'Verifique se seu usuário possui a feature "update:item_identifiers".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Update fields and clear optional fields without changing audit data", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_identifiers"],
      });
      const issuer = await orchestrator.createAnAgent();
      const existing = await orchestrator.createItemIdentifier({
        issuer_agent_id: issuer.id,
        notes: "Nota",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            identifier_type: " Externo ",
            value: " EXT-2 ",
            issuer_agent_id: null,
            notes: null,
            deleted_at: new Date(),
            deleted_by: randomUUID(),
            id: randomUUID(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(existing)),
        identifier_type: "Externo",
        value: "EXT-2",
        issuer_agent_id: null,
        notes: null,
        updated_at: expect.any(String),
      });
    });

    test("Reject duplicate identifier on update", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_identifiers"],
      });
      const first = await orchestrator.createItemIdentifier();
      const existing = await orchestrator.createItemIdentifier({
        item_id: first.item_id,
        value: "OUTRO",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ value: " ant-001 " }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Este tipo e valor já estão cadastrados para o item.",
        action: "Informe outro tipo ou valor para o identificador.",
        status_code: 400,
      });
      expect(await itemIdentifier.findOneById(existing.id)).toEqual(existing);
    });

    test("Move an identifier to another item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_identifiers"],
      });
      const existing = await orchestrator.createItemIdentifier();
      const target = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ item_id: target.id }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(existing)),
        item_id: target.id,
        updated_at: expect.any(String),
      });
    });

    test("Reject collision when moving an identifier", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_identifiers"],
      });
      const existing = await orchestrator.createItemIdentifier();
      const target = await orchestrator.createItemIdentifier();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ item_id: target.item_id }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Este tipo e valor já estão cadastrados para o item.",
        action: "Informe outro tipo ou valor para o identificador.",
        status_code: 400,
      });
    });

    test("Reject missing identifier", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_identifiers"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${randomUUID()}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ value: "Y" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Identificador do item não encontrado.",
        action: "Verifique se o identificador está correto.",
        status_code: 404,
      });
    });

    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_identifiers"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/invalid`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ value: "Y" }),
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

    test("Reject empty update after filtering protected fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_identifiers"],
      });
      const existing = await orchestrator.createItemIdentifier();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            deleted_at: new Date(),
            deleted_by: randomUUID(),
          }),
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

    test("Reject null required value", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_identifiers"],
      });
      const existing = await orchestrator.createItemIdentifier();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ value: null }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo value é obrigatório.",
        action: "Informe um texto não vazio para value.",
        status_code: 400,
      });
    });

    test("Read permission does not grant update access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_identifiers"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${randomUUID()}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ value: "Y" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:item_identifiers".',
        status_code: 403,
      });
    });

    test("Reject editing a deleted identifier", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:item_identifiers"],
      });
      const existing = await orchestrator.createItemIdentifier();
      await itemIdentifier.softDelete(
        existing.id,
        user.id,
        "Exclusão de teste",
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${existing.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ value: "Y" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Identificador do item não encontrado.",
        action: "Verifique se o identificador está correto.",
        status_code: 404,
      });
    });
  });
});
