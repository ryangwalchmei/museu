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

describe("POST /api/v1/item_agent_roles", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item agent roles", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        { method: "POST", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:item_agent_roles".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access item agent roles", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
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
          'Verifique se seu usuário possui a feature "create:item_agent_roles".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Create a participation and ignore protected fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            agent_id: agent.id,
            role: "creator",
            attribution_status: "confirmed",
            id: randomUUID(),
            deleted_at: new Date(),
            deleted_by: randomUUID(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        agent_id: agent.id,
        role: "creator",
        attribution_status: "confirmed",
        start_year: null,
        end_year: null,
        date_description: null,
        source_document_id: null,
        notes: null,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });
    test("Allow multiple periods for the same item agent and role", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const agent = await orchestrator.createAnAgent();
      await orchestrator.createItemAgentRole({
        item_id: item.id,
        agent_id: agent.id,
        start_year: 1900,
        end_year: 1910,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            agent_id: agent.id,
            role: "creator",
            attribution_status: "confirmed",
            start_year: 1920,
            end_year: 1930,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        agent_id: agent.id,
        role: "creator",
        attribution_status: "confirmed",
        start_year: 1920,
        end_year: 1930,
        date_description: null,
        source_document_id: null,
        notes: null,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });
    test("Create an attributed participation with source and date description", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const agent = await orchestrator.createAnAgent();
      const document = await orchestrator.createDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            agent_id: agent.id,
            role: "creator",
            attribution_status: "attributed",
            source_document_id: document.id,
            start_year: -300,
            end_year: -200,
            date_description: " Cerca de 250 a.C. ",
            notes: " Evidência documental ",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        agent_id: agent.id,
        role: "creator",
        attribution_status: "attributed",
        start_year: -300,
        end_year: -200,
        date_description: "Cerca de 250 a.C.",
        source_document_id: document.id,
        notes: "Evidência documental",
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });
    test("Reject missing agent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            role: "creator",
            attribution_status: "confirmed",

            agent_id: undefined,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo agent_id é inválido.",
        action: "Informe um UUID válido para agent_id.",
        status_code: 400,
      });
    });
    test("Reject unknown role", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            agent_id: agent.id,
            attribution_status: "confirmed",

            role: "invalid",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo role é inválido.",
        action:
          "Informe um dos valores: creator, manufacturer, designer, former_owner, user, other.",
        status_code: 400,
      });
    });
    test("Require attribution status", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            agent_id: agent.id,
            role: "creator",

            attribution_status: undefined,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo attribution_status é inválido.",
        action: "Informe um dos valores: confirmed, attributed, uncertain.",
        status_code: 400,
      });
    });
    test("Reject reversed years", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            agent_id: agent.id,
            role: "creator",
            attribution_status: "confirmed",

            start_year: 2000,
            end_year: 1900,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O intervalo de anos é inválido.",
        action: "Informe o ano final maior ou igual ao ano inicial.",
        status_code: 400,
      });
    });
    test("Reject fractional year", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            agent_id: agent.id,
            role: "creator",
            attribution_status: "confirmed",

            start_year: 1.5,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo start_year é inválido.",
        action: "Informe um ano inteiro válido ou null.",
        status_code: 400,
      });
    });
    test("Reject year outside PostgreSQL integer range", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            agent_id: agent.id,
            role: "creator",
            attribution_status: "confirmed",

            end_year: 2147483648,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo end_year é inválido.",
        action: "Informe um ano inteiro válido ou null.",
        status_code: 400,
      });
    });
    test("Reject nonexistent item", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            agent_id: agent.id,
            role: "creator",
            attribution_status: "confirmed",

            item_id: randomUUID(),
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
    test("Reject nonexistent agent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            role: "creator",
            attribution_status: "confirmed",

            agent_id: randomUUID(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Agente inválido.",
        action: "Selecione um agente existente e não excluído.",
        status_code: 400,
      });
    });
    test("Reject nonexistent source document", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            agent_id: agent.id,
            role: "creator",
            attribution_status: "confirmed",

            source_document_id: randomUUID(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Documento de fonte inválido.",
        action: "Selecione um documento existente e não excluído.",
        status_code: 400,
      });
    });
    test("Reject invalid source ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            agent_id: agent.id,
            role: "creator",
            attribution_status: "confirmed",

            source_document_id: "invalid",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo source_document_id é inválido.",
        action: "Informe um UUID válido para source_document_id.",
        status_code: 400,
      });
    });
    test("Reject non text notes", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const agent = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            agent_id: agent.id,
            role: "creator",
            attribution_status: "confirmed",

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
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const agent = await orchestrator.createAnAgent();
      await database.query({
        text: "UPDATE collection_items SET deleted_at=now(), deleted_by=$2 WHERE id=$1",
        values: [item.id, user.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            agent_id: agent.id,
            role: "creator",
            attribution_status: "confirmed",

            item_id: item.id,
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
    test("Reject deleted agent", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const agent = await orchestrator.createAnAgent();
      await database.query({
        text: "UPDATE agents SET deleted_at=now(), deleted_by=$2 WHERE id=$1",
        values: [agent.id, user.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            role: "creator",
            attribution_status: "confirmed",

            agent_id: agent.id,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Agente inválido.",
        action: "Selecione um agente existente e não excluído.",
        status_code: 400,
      });
    });
    test("Reject deleted document", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_agent_roles"],
      });
      const item = await orchestrator.createCollectionItem();
      const agent = await orchestrator.createAnAgent();
      const document = await orchestrator.createDocument();
      await database.query({
        text: "UPDATE documents SET deleted_at=now(), deleted_by=$2 WHERE id=$1",
        values: [document.id, user.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            agent_id: agent.id,
            role: "creator",
            attribution_status: "confirmed",

            source_document_id: document.id,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Documento de fonte inválido.",
        action: "Selecione um documento existente e não excluído.",
        status_code: 400,
      });
    });
    test("Read permission does not grant write access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_agent_roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_agent_roles`,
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
          'Verifique se seu usuário possui a feature "create:item_agent_roles".',
        status_code: 403,
      });
    });
  });
});
