import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import { Collection } from "models/core/collection";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/collections", () => {
  describe("Anonymous user", () => {
    test("Should not be able to create a collection", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/collections`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: "Coleção de Teste",
          description: "Descrição da coleção de teste.",
          is_active: true,
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:collections".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to create a collection", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await fetch(`${webserver.origin}/api/v1/collections`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Coleção de Teste",
          description: "Descrição da coleção de teste.",
          is_active: true,
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:collections".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("valid data should to create with success", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collections", "create:collections"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/collections`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Coleção de Teste",
          description: "Descrição da coleção de teste.",
          is_active: true,
        }),
      });

      expect(response.status).toBe(200);
      const responseBody: Collection = await response.json();

      expect(responseBody).toEqual({
        id: responseBody.id,
        name: "Coleção de Teste",
        description: "Descrição da coleção de teste.",
        is_active: true,
        created_at: responseBody.created_at,
        updated_at: responseBody.updated_at,
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("No name specified", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collections", "create:collections"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/collections`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          description: "Descrição da coleção de teste.",
          is_active: true,
        }),
      });

      expect(response.status).toBe(400);
      const responseBody: Collection = await response.json();

      expect(responseBody).toEqual({
        name: "ValidationError",
        action: "Insira um nome para a coleção.",
        message: "Nome da coleção é obrigatório.",
        status_code: 400,
      });
    });

    test("String name with an empty space", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collections", "create:collections"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/collections`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: " ",
          description: "Descrição da coleção de teste.",
          is_active: true,
        }),
      });

      expect(response.status).toBe(400);
      const responseBody: Collection = await response.json();

      expect(responseBody).toEqual({
        name: "ValidationError",
        action: "Insira um nome válido para a coleção.",
        message: "Nome da coleção não pode ser vazio.",
        status_code: 400,
      });
    });

    test("No description specified", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collections", "create:collections"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/collections`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Coleção de Teste",
          is_active: true,
        }),
      });

      expect(response.status).toBe(400);
      const responseBody: Collection = await response.json();

      expect(responseBody).toEqual({
        name: "ValidationError",
        action: "Insira uma descrição para a coleção.",
        message: "Descrição da coleção é obrigatória.",
        status_code: 400,
      });
    });

    test("String description with an empty space", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collections", "create:collections"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/collections`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Coleção de Teste",
          description: " ",
          is_active: true,
        }),
      });

      expect(response.status).toBe(400);
      const responseBody: Collection = await response.json();

      expect(responseBody).toEqual({
        name: "ValidationError",
        action: "Insira uma descrição para a coleção.",
        message: "Descrição da coleção é obrigatória.",
        status_code: 400,
      });
    });
  });
});
