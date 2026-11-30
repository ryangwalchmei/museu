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

async function updateCategoryRequest(
  categoryId: string,
  body: Record<string, unknown>,
  sessionToken?: string,
) {
  return fetch(`${webserver.origin}/api/v1/categories/${categoryId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(sessionToken && {
        Cookie: `session_id=${sessionToken}`,
      }),
    },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/v1/categories/:categoryId", () => {
  describe("Anonymous user", () => {
    test("Should not be able to update a category", async () => {
      const categoryCreated = await orchestrator.createACategory();

      const response = await updateCategoryRequest(categoryCreated.id, {
        name: "Updated Category",
      });

      const responseBody = await response.json();

      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:categories".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to update a category", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const categoryCreated = await orchestrator.createACategory();

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          name: "Updated Category",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:categories".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Update all category fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();
      const parentCategory = await orchestrator.createACategory();

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          parent_id: parentCategory.id,
          code: "UPDATED-CODE",
          name: "Updated Category",
          description: "Updated description.",
          is_active: false,
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: categoryCreated.id,
        parent_id: parentCategory.id,
        code: "UPDATED-CODE",
        name: "Updated Category",
        description: "Updated description.",
        is_active: false,
        created_at: categoryCreated.created_at.toISOString(),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Update only the category name", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          name: "New Category Name",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...categoryCreated,
        name: "New Category Name",
        created_at: categoryCreated.created_at.toISOString(),
        updated_at: expect.any(String),
      });
    });

    test("Update only the category code", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          code: "NEW-CODE",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(responseBody.code).toBe("NEW-CODE");
      expect(responseBody.name).toBe(categoryCreated.name);
    });

    test("Update only the category description", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          description: "New description.",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(responseBody.description).toBe("New description.");
      expect(responseBody.name).toBe(categoryCreated.name);
    });

    test("Remove the category description", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const categoryCreated = await orchestrator.createACategory({
        description: "Original description.",
      });

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          description: null,
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(responseBody.description).toBeNull();
    });

    test("Deactivate an active category", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const categoryCreated = await orchestrator.createACategory({
        is_active: true,
      });

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          is_active: false,
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(responseBody.is_active).toBe(false);
    });

    test("Activate an inactive category", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const categoryCreated = await orchestrator.createACategory({
        is_active: false,
      });

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          is_active: true,
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(responseBody.is_active).toBe(true);
    });

    test("Normalize the category code to uppercase", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          code: "lowercase-update",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(responseBody.code).toBe("LOWERCASE-UPDATE");
    });

    test("Normalize surrounding whitespace", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          code: "  TRIM-UPDATE  ",
          name: "  Updated Name  ",
          description: "  Updated Description  ",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(responseBody).toMatchObject({
        code: "TRIM-UPDATE",
        name: "Updated Name",
        description: "Updated Description",
      });
    });

    test("Update a category without changing its own code", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          code: categoryCreated.code,
          name: "Updated Category Name",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(responseBody.code).toBe(categoryCreated.code);
      expect(responseBody.name).toBe("Updated Category Name");
    });

    test("Update a category with duplicated code", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const categoryCreated1 = await orchestrator.createACategory();
      const categoryCreated2 = await orchestrator.createACategory();

      const response = await updateCategoryRequest(
        categoryCreated2.id,
        {
          code: categoryCreated1.code,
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

    test("Update a category with a previously deleted code", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const deletedCategory = await orchestrator.createACategory();
      const categoryCreated = await orchestrator.createACategory();

      await database.query({
        text: `
          UPDATE
            categories
          SET
            deleted_at = now(),
            deleted_by = $2,
            is_active = false
          WHERE
            id = $1
          ;
        `,
        values: [deletedCategory.id, user.id],
      });

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          code: deletedCategory.code,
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

    test("Update a non-existent category", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const response = await updateCategoryRequest(
        randomUUID(),
        {
          name: "Updated Category",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Categoria não encontrada.",
        action: "Verifique se o identificador da categoria está correto.",
        status_code: 404,
      });
    });

    test("Update a deleted category", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();

      await database.query({
        text: `
          UPDATE
            categories
          SET
            deleted_at = now(),
            deleted_by = $2,
            is_active = false
          WHERE
            id = $1
          ;
        `,
        values: [categoryCreated.id, user.id],
      });

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          name: "Updated Deleted Category",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Categoria não encontrada.",
        action: "Verifique se o identificador da categoria está correto.",
        status_code: 404,
      });
    });

    test("Update a category with an invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const response = await updateCategoryRequest(
        "INVALID-ID",
        {
          name: "Updated Category",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Identificador da categoria é inválido.",
        action: "Informe um identificador válido para a categoria.",
        status_code: 400,
      });
    });

    test("Update the category updated_at field", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();

      await database.query({
        text: `
          UPDATE
            categories
          SET
            updated_at = now() - interval '1 day'
          WHERE
            id = $1
          ;
        `,
        values: [categoryCreated.id],
      });

      const previousCategory = await database.query({
        text: `
          SELECT
            updated_at
          FROM
            categories
          WHERE
            id = $1
          ;
        `,
        values: [categoryCreated.id],
      });

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          name: "Updated Timestamp Category",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(new Date(responseBody.updated_at).getTime()).toBeGreaterThan(
        new Date(previousCategory.rows[0].updated_at).getTime(),
      );

      expect(responseBody.created_at).toBe(
        categoryCreated.created_at.toISOString(),
      );
    });

    test("Do not allow updates to protected fields", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["update:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();

      const response = await updateCategoryRequest(
        categoryCreated.id,
        {
          id: randomUUID(),
          name: "Updated Category",
          created_at: "2000-01-01T00:00:00.000Z",
          updated_at: "2000-01-01T00:00:00.000Z",
          deleted_at: "2000-01-01T00:00:00.000Z",
          deleted_by: user.id,
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(responseBody.id).toBe(categoryCreated.id);
      expect(responseBody.name).toBe("Updated Category");
      expect(responseBody.created_at).toBe(
        categoryCreated.created_at.toISOString(),
      );
      expect(responseBody.updated_at).not.toBe("2000-01-01T00:00:00.000Z");
      expect(responseBody.deleted_at).toBeNull();
      expect(responseBody.deleted_by).toBeNull();

      const persistedCategory = await database.query({
        text: `
          SELECT
            *
          FROM
            categories
          WHERE
            id = $1
          ;
        `,
        values: [categoryCreated.id],
      });

      expect(persistedCategory.rows[0]).toMatchObject({
        id: categoryCreated.id,
        name: "Updated Category",
        created_at: categoryCreated.created_at,
        deleted_at: null,
        deleted_by: null,
      });

      expect(persistedCategory.rows[0].updated_at.toISOString()).not.toBe(
        "2000-01-01T00:00:00.000Z",
      );
    });

    describe("Category hierarchy", () => {
      test("Transform a root category into a subcategory", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["update:categories"],
        });

        const categoryCreated = await orchestrator.createACategory();
        const parentCategory = await orchestrator.createACategory();

        const response = await updateCategoryRequest(
          categoryCreated.id,
          {
            parent_id: parentCategory.id,
          },
          session.token,
        );

        const responseBody = await response.json();

        expect(response.status).toBe(200);
        expect(responseBody.parent_id).toBe(parentCategory.id);
      });

      test("Transform a subcategory into a root category", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["update:categories"],
        });

        const parentCategory = await orchestrator.createACategory();

        const childCategory = await orchestrator.createACategory({
          parent_id: parentCategory.id,
        });

        const response = await updateCategoryRequest(
          childCategory.id,
          {
            parent_id: null,
          },
          session.token,
        );

        const responseBody = await response.json();

        expect(response.status).toBe(200);
        expect(responseBody.parent_id).toBeNull();
      });

      test("Move a subcategory to another parent", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["update:categories"],
        });

        const parentCategory1 = await orchestrator.createACategory();
        const parentCategory2 = await orchestrator.createACategory();

        const childCategory = await orchestrator.createACategory({
          parent_id: parentCategory1.id,
        });

        const response = await updateCategoryRequest(
          childCategory.id,
          {
            parent_id: parentCategory2.id,
          },
          session.token,
        );

        const responseBody = await response.json();

        expect(response.status).toBe(200);
        expect(responseBody.parent_id).toBe(parentCategory2.id);
      });

      test("Update a category with a non-existent parent", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["update:categories"],
        });

        const categoryCreated = await orchestrator.createACategory();

        const response = await updateCategoryRequest(
          categoryCreated.id,
          {
            parent_id: randomUUID(),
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

      test("Update a category with an inactive parent", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["update:categories"],
        });

        const parentCategory = await orchestrator.createACategory({
          is_active: false,
        });

        const categoryCreated = await orchestrator.createACategory();

        expect(parentCategory.is_active).toBe(false);

        const response = await updateCategoryRequest(
          categoryCreated.id,
          {
            parent_id: parentCategory.id,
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

      test("Update a category with a deleted parent", async () => {
        const { user, session } = await orchestrator.createAuthenticatedUser({
          features: ["update:categories"],
        });

        const parentCategory = await orchestrator.createACategory();
        const categoryCreated = await orchestrator.createACategory();

        await database.query({
          text: `
            UPDATE
              categories
            SET
              deleted_at = now(),
              deleted_by = $2,
              is_active = false
            WHERE
              id = $1
            ;
          `,
          values: [parentCategory.id, user.id],
        });

        const response = await updateCategoryRequest(
          categoryCreated.id,
          {
            parent_id: parentCategory.id,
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

      test("Do not allow a category to be its own parent", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["update:categories"],
        });

        const categoryCreated = await orchestrator.createACategory();

        const response = await updateCategoryRequest(
          categoryCreated.id,
          {
            parent_id: categoryCreated.id,
          },
          session.token,
        );

        const responseBody = await response.json();

        expect(response.status).toBe(400);
        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "Uma categoria não pode ser sua própria categoria pai.",
          action: "Selecione outra categoria pai.",
          status_code: 400,
        });
      });

      test("Do not allow direct circular hierarchy", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["update:categories"],
        });

        const parentCategory = await orchestrator.createACategory();

        const childCategory = await orchestrator.createACategory({
          parent_id: parentCategory.id,
        });

        const response = await updateCategoryRequest(
          parentCategory.id,
          {
            parent_id: childCategory.id,
          },
          session.token,
        );

        const responseBody = await response.json();

        expect(response.status).toBe(400);
        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "Referência hierárquica circular detectada.",
          action:
            "Selecione uma categoria pai que não seja descendente da categoria atual.",
          status_code: 400,
        });
      });

      test("Do not allow indirect circular hierarchy", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["update:categories"],
        });

        const rootCategory = await orchestrator.createACategory();

        const childCategory = await orchestrator.createACategory({
          parent_id: rootCategory.id,
        });

        const grandchildCategory = await orchestrator.createACategory({
          parent_id: childCategory.id,
        });

        const response = await updateCategoryRequest(
          rootCategory.id,
          {
            parent_id: grandchildCategory.id,
          },
          session.token,
        );

        const responseBody = await response.json();

        expect(response.status).toBe(400);
        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "Referência hierárquica circular detectada.",
          action:
            "Selecione uma categoria pai que não seja descendente da categoria atual.",
          status_code: 400,
        });
      });
    });

    describe("Input validation", () => {
      test.each([
        {
          scenario: "with empty input",
          input: {},
          message: "Nenhum dado foi enviado para atualização.",
          action: "Preencha os campos requeridos e tente novamente.",
        },
        {
          scenario: "with only protected fields",
          input: { id: randomUUID() },
          message: "Nenhum campo foi informado para atualização.",
          action: "Informe pelo menos um campo para atualizar a categoria.",
        },
        {
          scenario: "with null code",
          input: { code: null },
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
          scenario: "with invalid code type",
          input: { code: 123 },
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
          scenario: "with null name",
          input: { name: null },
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
          scenario: "with invalid name type",
          input: { name: 123 },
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
          scenario: "with whitespace description",
          input: { description: "   " },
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
          input: { is_active: "false" },
          message: "Status da categoria é inválido.",
          action: "Informe um valor booleano para o status da categoria.",
        },
        {
          scenario: "with null is_active",
          input: { is_active: null },
          message: "Status da categoria é inválido.",
          action: "Informe um valor booleano para o status da categoria.",
        },
        {
          scenario: "with invalid parent ID",
          input: { parent_id: "INVALID-PARENT-ID" },
          message: "Identificador da categoria pai é inválido.",
          action: "Informe um identificador válido para a categoria pai.",
        },
      ])("Update a category $scenario", async ({ input, message, action }) => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["update:categories"],
        });

        const categoryCreated = await orchestrator.createACategory();

        const response = await updateCategoryRequest(
          categoryCreated.id,
          input,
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
