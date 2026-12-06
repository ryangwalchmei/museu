import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import agent from "models/core/agent";
import collectionItem from "models/core/collection-item";
import webserver from "infra/webserver";
import itemIdentifier from "models/core/item-identifier";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/item_identifiers", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item identifiers", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        { method: "POST", headers: {} },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:item_identifiers".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access item identifiers", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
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
          'Verifique se seu usuário possui a feature "create:item_identifiers".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Create an identifier with defaults and ignore protected fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const item = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            identifier_type: " Código antigo ",
            value: " ANT-001 ",
            id: randomUUID(),
            deleted_at: new Date(),
            deleted_by: randomUUID(),
            created_at: "1900-01-01",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        identifier_type: "Código antigo",
        value: "ANT-001",
        issuer_agent_id: null,
        notes: null,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Create an identifier with issuer and notes", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const item = await orchestrator.createCollectionItem();
      const issuer = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            identifier_type: "Código antigo",
            value: "ANT-001",
            issuer_agent_id: issuer.id,
            notes: " Nota ",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        identifier_type: "Código antigo",
        value: "ANT-001",
        issuer_agent_id: issuer.id,
        notes: "Nota",
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Reject missing item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ identifier_type: "X", value: "Y" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo item_id é inválido.",
        action: "Informe um UUID válido para item_id.",
        status_code: 400,
      });
    });

    test("Reject blank identifier type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const item = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            identifier_type: " ",
            value: "Y",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo identifier_type é obrigatório.",
        action: "Informe um texto não vazio para identifier_type.",
        status_code: 400,
      });
    });

    test("Reject non-text value", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const item = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            identifier_type: "X",
            value: 12,
          }),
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

    test("Reject blank value", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const item = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            identifier_type: "X",
            value: " ",
          }),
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

    test("Reject missing item reference", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: randomUUID(),
            identifier_type: "X",
            value: "Y",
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

    test("Reject missing issuer reference", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const item = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            identifier_type: "X",
            value: "Y",
            issuer_agent_id: randomUUID(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Agente emissor inválido.",
        action: "Selecione um agente existente e não excluído.",
        status_code: 400,
      });
    });

    test("Reject malformed issuer ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const item = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            identifier_type: "X",
            value: "Y",
            issuer_agent_id: "invalid",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo issuer_agent_id é inválido.",
        action: "Informe um UUID válido para issuer_agent_id.",
        status_code: 400,
      });
    });

    test("Reject non-text notes", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const item = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            identifier_type: "X",
            value: "Y",
            notes: [],
          }),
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

    test("Reject deleted item", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const item = await orchestrator.createCollectionItem();
      await collectionItem.softDelete(item.id, user.id, "Exclusão de teste");
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            identifier_type: "X",
            value: "Y",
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

    test("Reject deleted issuer", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const item = await orchestrator.createCollectionItem();
      const issuer = await orchestrator.createAnAgent();
      await agent.softDelete(issuer.id, user.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            identifier_type: "X",
            value: "Y",
            issuer_agent_id: issuer.id,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Agente emissor inválido.",
        action: "Selecione um agente existente e não excluído.",
        status_code: 400,
      });
    });

    test("Reject duplicate type and value ignoring case and surrounding spaces", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const existing = await orchestrator.createItemIdentifier();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: existing.item_id,
            identifier_type: " código antigo ",
            value: " ant-001 ",
          }),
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

    test("Allow the same type and value on another item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      await orchestrator.createItemIdentifier();
      const item = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            identifier_type: "Código antigo",
            value: "ANT-001",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        identifier_type: "Código antigo",
        value: "ANT-001",
        issuer_agent_id: null,
        notes: null,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Allow reuse after logical deletion", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const existing = await orchestrator.createItemIdentifier();
      await itemIdentifier.softDelete(
        existing.id,
        user.id,
        "Exclusão de teste",
      );
      const item = { id: existing.item_id };
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            identifier_type: "Código antigo",
            value: "ANT-001",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        identifier_type: "Código antigo",
        value: "ANT-001",
        issuer_agent_id: null,
        notes: null,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
      expect(responseBody.id).not.toBe(existing.id);
    });

    test("Read permission does not grant create access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_identifiers"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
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
          'Verifique se seu usuário possui a feature "create:item_identifiers".',
        status_code: 403,
      });
    });

    test("Reject duplicate simultaneous requests", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const item = await orchestrator.createCollectionItem();
      const input = {
        item_id: item.id,
        identifier_type: "Código antigo",
        value: "ANT-001",
      };
      const [firstResponse, secondResponse] = await Promise.all([
        fetch(`${webserver.origin}/api/v1/item_identifiers`, {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(input),
        }),
        fetch(`${webserver.origin}/api/v1/item_identifiers`, {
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
      expect(firstResponse.status === 201 ? firstBody : secondBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        identifier_type: "Código antigo",
        value: "ANT-001",
        issuer_agent_id: null,
        notes: null,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
      expect(firstResponse.status === 400 ? firstBody : secondBody).toEqual({
        name: "ValidationError",
        message: "Este tipo e valor já estão cadastrados para o item.",
        action: "Informe outro tipo ou valor para o identificador.",
        status_code: 400,
      });
    });
  });
});
