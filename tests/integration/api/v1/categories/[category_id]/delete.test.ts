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

async function deleteCategoryRequest(
  categoryId: string,
  sessionToken?: string,
) {
  return fetch(`${webserver.origin}/api/v1/categories/${categoryId}`, {
    method: "DELETE",
    body: JSON.stringify({ reason: "Exclusão de teste" }),
    headers: {
      "Content-Type": "application/json",
      ...(sessionToken && {
        Cookie: `session_id=${sessionToken}`,
      }),
    },
  });
}

describe("DELETE /api/v1/categories/:category_id", () => {
  describe("Anonymous user", () => {
    test("Should not be able to delete a category", async () => {
      const categoryCreated = await orchestrator.createACategory();

      const response = await deleteCategoryRequest(categoryCreated.id);

      const responseBody = await response.json();

      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "remove:categories".',
        status_code: 403,
      });

      const categoryInDatabase = await database.query({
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

      expect(categoryInDatabase.rows[0].deleted_at).toBeNull();
      expect(categoryInDatabase.rows[0].deleted_by).toBeNull();
    });
  });

  describe("Default user", () => {
    test("Should not be able to delete a category", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const categoryCreated = await orchestrator.createACategory();

      const response = await deleteCategoryRequest(
        categoryCreated.id,
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "remove:categories".',
        status_code: 403,
      });

      const categoryInDatabase = await database.query({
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

      expect(categoryInDatabase.rows[0].deleted_at).toBeNull();
      expect(categoryInDatabase.rows[0].deleted_by).toBeNull();
    });
  });

  describe("Privileged user", () => {
    test("Delete an existing active category", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["remove:categories"],
      });

      const categoryCreated = await orchestrator.createACategory({
        is_active: true,
      });

      const response = await deleteCategoryRequest(
        categoryCreated.id,
        session.token,
      );

      expect(response.status).toBe(204);
      expect(await response.text()).toBe("");

      const categoryDeleted = await database.query({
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

      expect(categoryDeleted.rowCount).toBe(1);

      expect(categoryDeleted.rows[0]).toEqual({
        id: categoryCreated.id,
        parent_id: categoryCreated.parent_id,
        code: categoryCreated.code,
        name: categoryCreated.name,
        description: categoryCreated.description,
        is_active: false,
        created_at: categoryCreated.created_at,
        updated_at: expect.any(Date),
        deleted_at: expect.any(Date),
        deleted_by: user.id,
      });
    });

    test("Delete an existing inactive category", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["remove:categories"],
      });

      const categoryCreated = await orchestrator.createACategory({
        is_active: false,
      });

      expect(categoryCreated.is_active).toBe(false);

      const response = await deleteCategoryRequest(
        categoryCreated.id,
        session.token,
      );

      expect(response.status).toBe(204);
      expect(await response.text()).toBe("");

      const categoryDeleted = await database.query({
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

      expect(categoryDeleted.rows[0]).toMatchObject({
        id: categoryCreated.id,
        is_active: false,
        deleted_at: expect.any(Date),
        deleted_by: user.id,
      });
    });

    test("Delete a non-existent category", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["remove:categories"],
      });

      const response = await deleteCategoryRequest(randomUUID(), session.token);

      const responseBody = await response.json();

      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Categoria não encontrada.",
        action: "Verifique se o identificador da categoria está correto.",
        status_code: 404,
      });
    });

    test("Delete a category with an invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["remove:categories"],
      });

      const response = await deleteCategoryRequest("INVALID-ID", session.token);

      const responseBody = await response.json();

      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Identificador da categoria é inválido.",
        action: "Informe um identificador válido para a categoria.",
        status_code: 400,
      });
    });

    test("Delete an already deleted category", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["remove:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();

      const firstResponse = await deleteCategoryRequest(
        categoryCreated.id,
        session.token,
      );

      expect(firstResponse.status).toBe(204);

      const secondResponse = await deleteCategoryRequest(
        categoryCreated.id,
        session.token,
      );

      const responseBody = await secondResponse.json();

      expect(secondResponse.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Categoria não encontrada.",
        action: "Verifique se o identificador da categoria está correto.",
        status_code: 404,
      });
    });

    test("Preserve deletion information on repeated deletion", async () => {
      const firstAuthenticatedUser = await orchestrator.createAuthenticatedUser(
        {
          features: ["remove:categories"],
        },
      );

      const secondAuthenticatedUser =
        await orchestrator.createAuthenticatedUser({
          features: ["remove:categories"],
        });

      const categoryCreated = await orchestrator.createACategory();

      const firstResponse = await deleteCategoryRequest(
        categoryCreated.id,
        firstAuthenticatedUser.session.token,
      );

      expect(firstResponse.status).toBe(204);

      const firstDeletedCategory = await database.query({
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

      const secondResponse = await deleteCategoryRequest(
        categoryCreated.id,
        secondAuthenticatedUser.session.token,
      );

      expect(secondResponse.status).toBe(404);

      const secondDeletedCategory = await database.query({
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

      expect(secondDeletedCategory.rows[0]).toEqual(
        firstDeletedCategory.rows[0],
      );

      expect(secondDeletedCategory.rows[0].deleted_by).toBe(
        firstAuthenticatedUser.user.id,
      );
    });

    test("Update the category updated_at field on deletion", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["remove:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();

      const previousCategory = await database.query({
        text: `
          UPDATE
            categories
          SET
            updated_at = now() - interval '1 day'
          WHERE
            id = $1
          RETURNING
            *
          ;
        `,
        values: [categoryCreated.id],
      });

      const response = await deleteCategoryRequest(
        categoryCreated.id,
        session.token,
      );

      expect(response.status).toBe(204);

      const categoryDeleted = await database.query({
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

      expect(categoryDeleted.rows[0].updated_at.getTime()).toBeGreaterThan(
        previousCategory.rows[0].updated_at.getTime(),
      );

      expect(categoryDeleted.rows[0].created_at).toEqual(
        categoryCreated.created_at,
      );

      expect(categoryDeleted.rows[0].updated_at).toEqual(
        categoryDeleted.rows[0].deleted_at,
      );
    });

    test("Do not permanently remove the category from database", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["remove:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();

      const response = await deleteCategoryRequest(
        categoryCreated.id,
        session.token,
      );

      expect(response.status).toBe(204);

      const categoryDeleted = await database.query({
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

      expect(categoryDeleted.rowCount).toBe(1);
      expect(categoryDeleted.rows[0].id).toBe(categoryCreated.id);
      expect(categoryDeleted.rows[0].deleted_at).not.toBeNull();
    });

    describe("Category hierarchy", () => {
      test("Delete a subcategory without children", async () => {
        const { user, session } = await orchestrator.createAuthenticatedUser({
          features: ["remove:categories"],
        });

        const parentCategory = await orchestrator.createACategory();

        const childCategory = await orchestrator.createACategory({
          parent_id: parentCategory.id,
        });

        const response = await deleteCategoryRequest(
          childCategory.id,
          session.token,
        );

        expect(response.status).toBe(204);

        const categoryDeleted = await database.query({
          text: `
            SELECT
              *
            FROM
              categories
            WHERE
              id = $1
            ;
          `,
          values: [childCategory.id],
        });

        expect(categoryDeleted.rows[0]).toMatchObject({
          id: childCategory.id,
          parent_id: parentCategory.id,
          is_active: false,
          deleted_at: expect.any(Date),
          deleted_by: user.id,
        });
      });

      test("Do not delete a category with active children", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["remove:categories"],
        });

        const parentCategory = await orchestrator.createACategory();

        await orchestrator.createACategory({
          parent_id: parentCategory.id,
          is_active: true,
        });

        const response = await deleteCategoryRequest(
          parentCategory.id,
          session.token,
        );

        const responseBody = await response.json();

        expect(response.status).toBe(409);
        expect(responseBody).toEqual({
          name: "ConflictError",
          message: "A categoria possui subcategorias vinculadas.",
          action:
            "Remova ou transfira as subcategorias antes de excluir esta categoria.",
          status_code: 409,
        });

        const categoryInDatabase = await database.query({
          text: `
            SELECT
              *
            FROM
              categories
            WHERE
              id = $1
            ;
          `,
          values: [parentCategory.id],
        });

        expect(categoryInDatabase.rows[0]).toEqual(parentCategory);
      });

      test("Do not delete a category with inactive children", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["remove:categories"],
        });

        const parentCategory = await orchestrator.createACategory();

        const childCategory = await orchestrator.createACategory({
          parent_id: parentCategory.id,
          is_active: false,
        });

        expect(childCategory.is_active).toBe(false);

        const response = await deleteCategoryRequest(
          parentCategory.id,
          session.token,
        );

        const responseBody = await response.json();

        expect(response.status).toBe(409);
        expect(responseBody).toEqual({
          name: "ConflictError",
          message: "A categoria possui subcategorias vinculadas.",
          action:
            "Remova ou transfira as subcategorias antes de excluir esta categoria.",
          status_code: 409,
        });
      });

      test("Delete a category with only deleted children", async () => {
        const { user, session } = await orchestrator.createAuthenticatedUser({
          features: ["remove:categories"],
        });

        const parentCategory = await orchestrator.createACategory();

        const childCategory = await orchestrator.createACategory({
          parent_id: parentCategory.id,
        });

        const childResponse = await deleteCategoryRequest(
          childCategory.id,
          session.token,
        );

        expect(childResponse.status).toBe(204);

        const parentResponse = await deleteCategoryRequest(
          parentCategory.id,
          session.token,
        );

        expect(parentResponse.status).toBe(204);
        expect(await parentResponse.text()).toBe("");

        const categoryDeleted = await database.query({
          text: `
            SELECT
              *
            FROM
              categories
            WHERE
              id = $1
            ;
          `,
          values: [parentCategory.id],
        });

        expect(categoryDeleted.rows[0]).toMatchObject({
          id: parentCategory.id,
          is_active: false,
          deleted_at: expect.any(Date),
          deleted_by: user.id,
        });
      });

      test("Do not delete a category with mixed deleted and existing children", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["remove:categories"],
        });

        const parentCategory = await orchestrator.createACategory();

        const childCategory1 = await orchestrator.createACategory({
          parent_id: parentCategory.id,
        });

        await orchestrator.createACategory({
          parent_id: parentCategory.id,
        });

        const childResponse = await deleteCategoryRequest(
          childCategory1.id,
          session.token,
        );

        expect(childResponse.status).toBe(204);

        const parentResponse = await deleteCategoryRequest(
          parentCategory.id,
          session.token,
        );

        const responseBody = await parentResponse.json();

        expect(parentResponse.status).toBe(409);
        expect(responseBody).toEqual({
          name: "ConflictError",
          message: "A categoria possui subcategorias vinculadas.",
          action:
            "Remova ou transfira as subcategorias antes de excluir esta categoria.",
          status_code: 409,
        });
      });

      test("Do not modify the parent when deleting a child category", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["remove:categories"],
        });

        const parentCategory = await orchestrator.createACategory();

        const childCategory = await orchestrator.createACategory({
          parent_id: parentCategory.id,
        });

        const response = await deleteCategoryRequest(
          childCategory.id,
          session.token,
        );

        expect(response.status).toBe(204);

        const parentCategoryInDatabase = await database.query({
          text: `
            SELECT
              *
            FROM
              categories
            WHERE
              id = $1
            ;
          `,
          values: [parentCategory.id],
        });

        expect(parentCategoryInDatabase.rows[0]).toEqual(parentCategory);
      });

      test("Delete a hierarchy from children to root", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["remove:categories"],
        });

        const rootCategory = await orchestrator.createACategory();

        const childCategory = await orchestrator.createACategory({
          parent_id: rootCategory.id,
        });

        const grandchildCategory = await orchestrator.createACategory({
          parent_id: childCategory.id,
        });

        const rootResponseBefore = await deleteCategoryRequest(
          rootCategory.id,
          session.token,
        );

        expect(rootResponseBefore.status).toBe(409);

        const childResponseBefore = await deleteCategoryRequest(
          childCategory.id,
          session.token,
        );

        expect(childResponseBefore.status).toBe(409);

        const grandchildResponse = await deleteCategoryRequest(
          grandchildCategory.id,
          session.token,
        );

        expect(grandchildResponse.status).toBe(204);

        const childResponse = await deleteCategoryRequest(
          childCategory.id,
          session.token,
        );

        expect(childResponse.status).toBe(204);

        const rootResponse = await deleteCategoryRequest(
          rootCategory.id,
          session.token,
        );

        expect(rootResponse.status).toBe(204);

        const deletedCategories = await database.query({
          text: `
            SELECT
              *
            FROM
              categories
            WHERE
              id = ANY($1::uuid[])
              AND deleted_at IS NOT NULL
            ;
          `,
          values: [[rootCategory.id, childCategory.id, grandchildCategory.id]],
        });

        expect(deletedCategories.rowCount).toBe(3);
      });
    });

    describe("Integration with other endpoints", () => {
      test("Do not list deleted categories", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["remove:categories", "read:categories"],
        });

        const categoryCreated = await orchestrator.createACategory();

        const deleteResponse = await deleteCategoryRequest(
          categoryCreated.id,
          session.token,
        );

        expect(deleteResponse.status).toBe(204);

        const response = await fetch(`${webserver.origin}/api/v1/categories`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        });

        const responseBody = await response.json();

        expect(response.status).toBe(200);

        expect(responseBody).not.toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: categoryCreated.id,
            }),
          ]),
        );
      });

      test("Do not update a deleted category", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["remove:categories", "update:categories"],
        });

        const categoryCreated = await orchestrator.createACategory();

        const deleteResponse = await deleteCategoryRequest(
          categoryCreated.id,
          session.token,
        );

        expect(deleteResponse.status).toBe(204);

        const response = await fetch(
          `${webserver.origin}/api/v1/categories/${categoryCreated.id}`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Cookie: `session_id=${session.token}`,
            },
            body: JSON.stringify({
              name: "Updated Deleted Category",
            }),
          },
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

      test("Do not allow reuse of a deleted category code", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["remove:categories", "create:categories"],
        });

        const categoryCreated = await orchestrator.createACategory();

        const deleteResponse = await deleteCategoryRequest(
          categoryCreated.id,
          session.token,
        );

        expect(deleteResponse.status).toBe(204);

        const response = await fetch(`${webserver.origin}/api/v1/categories`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            code: categoryCreated.code,
            name: "New Category",
          }),
        });

        const responseBody = await response.json();

        expect(response.status).toBe(400);
        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "O código informado já está em uso.",
          action: "Insira um código diferente para a categoria.",
          status_code: 400,
        });
      });

      test("Do not allow creating children under a deleted category", async () => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["remove:categories", "create:categories"],
        });

        const parentCategory = await orchestrator.createACategory();

        const deleteResponse = await deleteCategoryRequest(
          parentCategory.id,
          session.token,
        );

        expect(deleteResponse.status).toBe(204);

        const response = await fetch(`${webserver.origin}/api/v1/categories`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            parent_id: parentCategory.id,
            code: "CHILD-OF-DELETED-PARENT",
            name: "New Child Category",
          }),
        });

        const responseBody = await response.json();

        expect(response.status).toBe(400);
        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "Categoria pai não encontrada.",
          action: "Selecione uma categoria pai existente.",
          status_code: 400,
        });
      });
    });
  });
});
