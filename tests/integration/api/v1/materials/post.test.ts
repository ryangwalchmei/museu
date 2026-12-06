import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import material from "models/core/material";
import { randomUUID } from "node:crypto";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/materials", () => {
  describe("Anonymous user", () => {
    test("Should not be able to create a material", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: "Unauthorized material" }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:materials".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to create a material", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Unauthorized material" }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:materials".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Create a material with all fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "MDF",
          description: "Painel de fibras",
          reference_uri: "https://example.com/mdf",
          is_active: false,
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(201);

      expect(responseBody).toEqual({
        id: expect.any(String),
        name: "MDF",
        description: "Painel de fibras",
        reference_uri: "https://example.com/mdf",
        is_active: false,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Create with default values", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Vidro" }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(201);

      expect(responseBody).toEqual({
        id: expect.any(String),
        name: "Vidro",
        description: null,
        reference_uri: null,
        is_active: true,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Normalize surrounding whitespace", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "  Bronze  ",
          description: "  Liga metálica  ",
          reference_uri: " https://example.com/bronze ",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(201);

      expect(responseBody).toMatchObject({
        name: "Bronze",
        description: "Liga metálica",
        reference_uri: "https://example.com/bronze",
      });
    });

    test("Ignore protected fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Cerâmica",
          id: randomUUID(),
          created_at: "2000-01-01",
          updated_at: "2000-01-01",
          deleted_at: "2000-01-01",
          deleted_by: randomUUID(),
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(201);

      expect(responseBody).toMatchObject({
        name: "Cerâmica",
        deleted_at: null,
        deleted_by: null,
      });
      expect(responseBody.created_at).not.toContain("2000-01-01");
      expect(responseBody.updated_at).not.toContain("2000-01-01");
    });

    test("No name specified", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ description: "Test" }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome do material é obrigatório.",
        action: "Insira um nome válido para o material.",
        status_code: 400,
      });
    });

    test("Reject null name", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: null }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome do material é obrigatório.",
        action: "Insira um nome válido para o material.",
        status_code: 400,
      });
    });

    test("Reject empty name", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "" }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome do material é obrigatório.",
        action: "Insira um nome válido para o material.",
        status_code: 400,
      });
    });

    test("Reject whitespace name", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: " " }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome do material é obrigatório.",
        action: "Insira um nome válido para o material.",
        status_code: 400,
      });
    });

    test("Reject invalid name type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: 123 }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome do material é obrigatório.",
        action: "Insira um nome válido para o material.",
        status_code: 400,
      });
    });

    test("Reject long name", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "a".repeat(256) }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome do material não pode ter mais de 255 caracteres.",
        action: "Reduza o tamanho do nome do material.",
        status_code: 400,
      });
    });

    test("Reject empty description", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Validation material", description: "" }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Descrição do material é inválida.",
        action: "Insira uma descrição válida ou deixe o campo vazio.",
        status_code: 400,
      });
    });

    test("Reject whitespace description", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Validation material", description: " " }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Descrição do material é inválida.",
        action: "Insira uma descrição válida ou deixe o campo vazio.",
        status_code: 400,
      });
    });

    test("Reject invalid description type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Validation material", description: 123 }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Descrição do material é inválida.",
        action: "Insira uma descrição válida ou deixe o campo vazio.",
        status_code: 400,
      });
    });

    test("Reject long description", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Validation material",
          description: "a".repeat(2001),
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Descrição do material não pode ter mais de 2000 caracteres.",
        action: "Reduza o tamanho da descrição do material.",
        status_code: 400,
      });
    });

    test("Reject empty URI", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Validation material",
          reference_uri: "",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "URI de referência do material é inválida.",
        action: "Informe uma URL HTTP ou HTTPS válida.",
        status_code: 400,
      });
    });

    test("Reject whitespace URI", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Validation material",
          reference_uri: " ",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "URI de referência do material é inválida.",
        action: "Informe uma URL HTTP ou HTTPS válida.",
        status_code: 400,
      });
    });

    test("Reject invalid URI type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Validation material",
          reference_uri: 123,
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "URI de referência do material é inválida.",
        action: "Informe uma URL HTTP ou HTTPS válida.",
        status_code: 400,
      });
    });

    test("Reject malformed URI", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Validation material",
          reference_uri: "invalid",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "URI de referência do material é inválida.",
        action: "Informe uma URL HTTP ou HTTPS válida.",
        status_code: 400,
      });
    });

    test("Reject FTP URI", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Validation material",
          reference_uri: "ftp://example.com",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "URI de referência do material é inválida.",
        action: "Informe uma URL HTTP ou HTTPS válida.",
        status_code: 400,
      });
    });

    test("Reject URI with credentials", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Validation material",
          reference_uri: "https://user:pass@example.com",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "URI de referência do material é inválida.",
        action: "Informe uma URL HTTP ou HTTPS válida.",
        status_code: 400,
      });
    });

    test("Reject URI with spaces", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Validation material",
          reference_uri: "https://example.com/a b",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "URI de referência do material é inválida.",
        action: "Informe uma URL HTTP ou HTTPS válida.",
        status_code: 400,
      });
    });

    test("Reject long URI", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Validation material",
          reference_uri: "https://example.com/" + "a".repeat(2048),
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          "URI de referência do material não pode ter mais de 2048 caracteres.",
        action: "Reduza o tamanho da URI de referência do material.",
        status_code: 400,
      });
    });

    test("Reject null status", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Validation material", is_active: null }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Status do material é inválido.",
        action: "Informe um valor booleano para o status do material.",
        status_code: 400,
      });
    });

    test("Reject invalid status type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Validation material",
          is_active: "false",
        }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Status do material é inválido.",
        action: "Informe um valor booleano para o status do material.",
        status_code: 400,
      });
    });

    test("Reject duplicate name", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const existing = await orchestrator.createAMaterial();

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: existing.name }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O nome informado já está em uso.",
        action: "Insira um nome diferente para o material.",
        status_code: 400,
      });
    });

    test("Reject case insensitive duplicate", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const existing = await orchestrator.createAMaterial();

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: existing.name.toUpperCase() }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O nome informado já está em uso.",
        action: "Insira um nome diferente para o material.",
        status_code: 400,
      });
    });

    test("Reject duplicate with whitespace", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const existing = await orchestrator.createAMaterial();

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: `  ${existing.name}  ` }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O nome informado já está em uso.",
        action: "Insira um nome diferente para o material.",
        status_code: 400,
      });
    });

    test("Reject previously deleted name", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:materials"],
      });

      const existing = await orchestrator.createAMaterial();
      const { user: deletingUser } = await orchestrator.createAuthenticatedUser(
        { features: ["delete:materials"] },
      );
      await material.softDelete(existing.id, deletingUser.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: existing.name }),
      });

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O nome informado já está em uso.",
        action: "Insira um nome diferente para o material.",
        status_code: 400,
      });
    });
  });
});
