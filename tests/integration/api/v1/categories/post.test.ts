import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import { randomUUID } from "node:crypto";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

async function createCategoryRequest(
  body: Record<string, unknown>,
  sessionToken?: string,
) {
  return fetch(`${webserver.origin}/api/v1/categories`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(sessionToken && {
        Cookie: `session_id=${sessionToken}`,
      }),
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/v1/categories", () => {
  describe("Anonymous user", () => {
    test("Should not be able to create a category", async () => {
      const response = await createCategoryRequest({
        code: "ANONYMOUS",
        name: "Categoria de Teste",
        description: "Descrição da categoria de teste.",
        is_active: true,
      });

      const responseBody = await response.json();

      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:categories".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to create a category", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await createCategoryRequest(
        {
          code: "DEFAULT",
          name: "Categoria de Teste",
          description: "Descrição da categoria de teste.",
          is_active: true,
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:categories".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Create a root category", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:categories"],
      });

      const response = await createCategoryRequest(
        {
          code: "ROOT",
          name: "Root Category",
          description: "Description of the root category.",
          is_active: true,
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        parent_id: null,
        code: "ROOT",
        name: "Root Category",
        description: "Description of the root category.",
        is_active: true,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Create a subcategory", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:categories"],
      });

      const parentCategory = await orchestrator.createACategory({
        code: "PARENT",
        name: "Parent Category",
        is_active: true,
      });

      const response = await createCategoryRequest(
        {
          parent_id: parentCategory.id,
          code: "SUBCAT",
          name: "Subcategory",
          description: "Description of the subcategory.",
          is_active: true,
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        parent_id: parentCategory.id,
        code: "SUBCAT",
        name: "Subcategory",
        description: "Description of the subcategory.",
        is_active: true,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Create an inactive category", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:categories"],
      });

      const response = await createCategoryRequest(
        {
          code: "INACTIVE",
          name: "Inactive Category",
          is_active: false,
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(201);
      expect(responseBody).toMatchObject({
        code: "INACTIVE",
        is_active: false,
      });
    });

    test("Create a category without description", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:categories"],
      });

      const response = await createCategoryRequest(
        {
          code: "NO-DESCRIPTION",
          name: "Category Without Description",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(201);
      expect(responseBody.description).toBeNull();
    });

    test("Create a category without is_active", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:categories"],
      });

      const response = await createCategoryRequest(
        {
          code: "DEFAULT-STATUS",
          name: "Default Status Category",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(201);
      expect(responseBody.is_active).toBe(true);
    });

    test("Create a category with lowercase code", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:categories"],
      });

      const response = await createCategoryRequest(
        {
          code: "lowercase-code",
          name: "Lowercase Code Category",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(201);
      expect(responseBody.code).toBe("LOWERCASE-CODE");
    });

    test("Create a category with duplicated code", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:categories"],
      });

      await orchestrator.createACategory({
        code: "DUPLICATED",
      });

      const response = await createCategoryRequest(
        {
          code: "DUPLICATED",
          name: "Duplicated Category",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O código informado já está em uso.",
        action: "Insira um código diferente para a categoria.",
        status_code: 400,
      });
    });

    test("Create a category with non-existent parent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:categories"],
      });

      const response = await createCategoryRequest(
        {
          parent_id: randomUUID(),
          code: "NON-EXISTENT-PARENT",
          name: "Category Without Parent",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Categoria pai não encontrada.",
        action: "Selecione uma categoria pai existente.",
        status_code: 400,
      });
    });

    test("Create a category with inactive parent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:categories"],
      });

      const parentCategory = await orchestrator.createACategory({
        code: "INACTIVE-PARENT",
        is_active: false,
      });

      const response = await createCategoryRequest(
        {
          parent_id: parentCategory.id,
          code: "INACTIVE-CHILD",
          name: "Child of Inactive Category",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "A categoria pai está inativa.",
        action: "Selecione uma categoria pai ativa.",
        status_code: 400,
      });
    });

    test("Create a category with deleted parent", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["create:categories"],
      });

      const parentCategory = await orchestrator.createACategory({
        code: "DELETED-PARENT",
        is_active: true,
      });

      await database.query({
        text: `
          UPDATE
            categories
          SET
            deleted_at = now(),
            deleted_by = $2,
            is_active = false,
            updated_at = now()
          WHERE
            id = $1
          ;
        `,
        values: [parentCategory.id, user.id],
      });

      const response = await createCategoryRequest(
        {
          parent_id: parentCategory.id,
          code: "DELETED-CHILD",
          name: "Child of Deleted Category",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Categoria pai não encontrada.",
        action: "Selecione uma categoria pai existente.",
        status_code: 400,
      });
    });

    test("Create a category with a previously deleted code", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["create:categories"],
      });

      const deletedCategory = await orchestrator.createACategory({
        code: "DELETED-CODE",
      });

      await database.query({
        text: `
          UPDATE
            categories
          SET
            deleted_at = now(),
            deleted_by = $2,
            is_active = false,
            updated_at = now()
          WHERE
            id = $1
          ;
        `,
        values: [deletedCategory.id, user.id],
      });

      const response = await createCategoryRequest(
        {
          code: "DELETED-CODE",
          name: "Category With Previously Deleted Code",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O código informado já está em uso.",
        action: "Insira um código diferente para a categoria.",
        status_code: 400,
      });
    });

    describe("Input validation", () => {
      test.each([
        {
          scenario: "without code",
          input: { code: undefined },
          message: "Código da categoria é obrigatório.",
          action: "Insira um código para a categoria.",
        },
        {
          scenario: "with empty code",
          input: { code: "" },
          message: "Código da categoria é obrigatório.",
          action: "Insira um código para a categoria.",
        },
        {
          scenario: "with whitespace code",
          input: { code: "   " },
          message: "Código da categoria é obrigatório.",
          action: "Insira um código para a categoria.",
        },
        {
          scenario: "with code longer than 30 characters",
          input: { code: "A".repeat(31) },
          message: "Código da categoria não pode ter mais de 30 caracteres.",
          action: "Reduza o tamanho do código da categoria.",
        },
        {
          scenario: "with invalid code",
          input: { code: "INVALID_CODE@" },
          message: "Código da categoria possui caracteres inválidos.",
          action: "Utilize apenas letras, números e hífens.",
        },
        {
          scenario: "without name",
          input: { name: undefined },
          message: "Nome da categoria é obrigatório.",
          action: "Insira um nome válido para a categoria.",
        },
        {
          scenario: "with empty name",
          input: { name: "" },
          message: "Nome da categoria é obrigatório.",
          action: "Insira um nome válido para a categoria.",
        },
        {
          scenario: "with whitespace name",
          input: { name: "   " },
          message: "Nome da categoria é obrigatório.",
          action: "Insira um nome válido para a categoria.",
        },
        {
          scenario: "with name longer than 150 characters",
          input: { name: "A".repeat(151) },
          message: "Nome da categoria não pode ter mais de 150 caracteres.",
          action: "Reduza o tamanho do nome da categoria.",
        },
        {
          scenario: "with invalid description",
          input: { description: 123 },
          message: "Descrição da categoria é inválida.",
          action: "Insira uma descrição válida ou deixe o campo vazio.",
        },
        {
          scenario: "with empty description",
          input: { description: "" },
          message: "Descrição da categoria é inválida.",
          action: "Insira uma descrição válida ou deixe o campo vazio.",
        },
        {
          scenario: "with description longer than 1000 characters",
          input: { description: "A".repeat(1001) },
          message:
            "Descrição da categoria não pode ter mais de 1000 caracteres.",
          action: "Reduza o tamanho da descrição da categoria.",
        },
        {
          scenario: "with invalid is_active",
          input: { is_active: "true" },
          message: "Status da categoria é inválido.",
          action: "Informe um valor booleano para o status da categoria.",
        },
        {
          scenario: "with invalid parent ID",
          input: { parent_id: "INVALID_PARENT_ID" },
          message: "Identificador da categoria pai é inválido.",
          action: "Informe um identificador válido para a categoria pai.",
        },
      ])("Create a category $scenario", async ({ input, message, action }) => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["create:categories"],
        });

        const response = await createCategoryRequest(
          {
            code: "VALID-CATEGORY",
            name: "Valid Category",
            description: "Valid description.",
            is_active: true,
            ...input,
          },
          session.token,
        );

        const responseBody = await response.json();

        expect(response.status).toBe(400);
        expect(responseBody).toEqual({
          name: "ValidationError",
          message,
          action,
          status_code: 400,
        });
      });
    });
  });
});
