import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import type { Material } from "models/core/material";
import material from "models/core/material";
import { randomUUID } from "node:crypto";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("PATCH /api/v1/materials/:material_id", () => {
  describe("Anonymous user", () => {
    test("Should not be able to update a material", async () => {
      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name: "Unauthorized material" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:materials".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to update a material", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: "Unauthorized material" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:materials".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Reject null name", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: null }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: "" }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: " " }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: 123 }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: "a".repeat(256) }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ description: "" }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ description: " " }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ description: 123 }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ description: "a".repeat(2001) }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reference_uri: "" }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reference_uri: " " }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reference_uri: 123 }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reference_uri: "invalid" }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reference_uri: "ftp://example.com" }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            reference_uri: "https://user:pass@example.com",
          }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reference_uri: "https://example.com/a b" }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            reference_uri: "https://example.com/" + "a".repeat(2048),
          }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ is_active: null }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ is_active: "false" }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();
      const existing = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: existing.name }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();
      const existing = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: existing.name.toUpperCase() }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();
      const existing = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: `  ${existing.name}  ` }),
        },
      );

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
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();
      const existing = await orchestrator.createAMaterial();
      const { user: deletingUser } = await orchestrator.createAuthenticatedUser(
        { features: ["delete:materials"] },
      );
      await material.softDelete(existing.id, deletingUser.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: existing.name }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O nome informado já está em uso.",
        action: "Insira um nome diferente para o material.",
        status_code: 400,
      });
    });

    test('Update name to "Updated material"', async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: "Updated material" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        ...materialCreated,
        name: "Updated material",
        created_at: materialCreated.created_at.toISOString(),
        updated_at: expect.any(String),
      });
    });

    test('Update description to "New description"', async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ description: "New description" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        ...materialCreated,
        description: "New description",
        created_at: materialCreated.created_at.toISOString(),
        updated_at: expect.any(String),
      });
    });

    test('Update reference_uri to "https://example.com/new"', async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reference_uri: "https://example.com/new" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        ...materialCreated,
        reference_uri: "https://example.com/new",
        created_at: materialCreated.created_at.toISOString(),
        updated_at: expect.any(String),
      });
    });

    test("Update description to null", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ description: null }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        ...materialCreated,
        description: null,
        created_at: materialCreated.created_at.toISOString(),
        updated_at: expect.any(String),
      });
    });

    test("Update reference_uri to null", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reference_uri: null }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        ...materialCreated,
        reference_uri: null,
        created_at: materialCreated.created_at.toISOString(),
        updated_at: expect.any(String),
      });
    });

    test("Update is_active to false", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ is_active: false }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        ...materialCreated,
        is_active: false,
        created_at: materialCreated.created_at.toISOString(),
        updated_at: expect.any(String),
      });
    });

    test("Update is_active to true", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial({
        is_active: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ is_active: true }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        ...materialCreated,
        is_active: true,
        created_at: materialCreated.created_at.toISOString(),
        updated_at: expect.any(String),
      });
    });

    test("Keep its own name", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: materialCreated.name.toUpperCase() }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody.name).toBe(materialCreated.name.toUpperCase());
    });

    test("Ignore protected fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            name: "Protected update",
            id: randomUUID(),
            deleted_at: "2000-01-01",
            deleted_by: randomUUID(),
            created_at: "2000-01-01",
            updated_at: "2000-01-01",
          }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        ...materialCreated,
        name: "Protected update",
        created_at: materialCreated.created_at.toISOString(),
        updated_at: expect.any(String),
      });
    });

    test("Reject empty input", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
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

    test("Reject only protected fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ id: randomUUID() }),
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

    test("Update timestamp", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();
      const previous = await database.query<Material>({
        text: `UPDATE materials SET updated_at = now() - interval '1 day' WHERE id = $1 RETURNING *;`,
        values: [materialCreated.id],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: "Timestamp update" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(new Date(responseBody.updated_at).getTime()).toBeGreaterThan(
        previous.rows[0].updated_at.getTime(),
      );
      expect(responseBody.created_at).toBe(
        materialCreated.created_at.toISOString(),
      );
    });

    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/INVALID-ID`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: "Updated" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Identificador do material é inválido.",
        action: "Informe um identificador válido para o material.",
        status_code: 400,
      });
    });

    test("Material not found", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${randomUUID()}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: "Updated" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Material não encontrado.",
        action: "Verifique se o identificador do material está correto.",
        status_code: 404,
      });
    });

    test("Reject deleted material", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();
      const { user: deletingUser } = await orchestrator.createAuthenticatedUser(
        { features: ["delete:materials"] },
      );
      await material.softDelete(materialCreated.id, deletingUser.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ name: "Updated" }),
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Material não encontrado.",
        action: "Verifique se o identificador do material está correto.",
        status_code: 404,
      });
    });
  });
});
