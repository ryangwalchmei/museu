import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

async function getCategoriesRequest(sessionToken?: string) {
  return fetch(`${webserver.origin}/api/v1/categories`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      ...(sessionToken && {
        Cookie: `session_id=${sessionToken}`,
      }),
    },
  });
}

describe("GET /api/v1/categories", () => {
  describe("Anonymous user", () => {
    test("List categories when no categories exist", async () => {
      const response = await getCategoriesRequest();
      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(responseBody).toEqual([]);
    });

    test("List all public categories", async () => {
      const categoryCreated1 = await orchestrator.createACategory({
        is_active: true,
      });

      const categoryCreated2 = await orchestrator.createACategory({
        is_active: true,
      });

      const response = await getCategoriesRequest();
      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: categoryCreated1.id,
            parent_id: categoryCreated1.parent_id,
            code: categoryCreated1.code,
            name: categoryCreated1.name,
            description: categoryCreated1.description,
          }),
          expect.objectContaining({
            id: categoryCreated2.id,
            parent_id: categoryCreated2.parent_id,
            code: categoryCreated2.code,
            name: categoryCreated2.name,
            description: categoryCreated2.description,
          }),
        ]),
      );
    });

    test("Do not list inactive categories", async () => {
      const inactiveCategory = await orchestrator.createACategory({
        is_active: false,
      });

      expect(inactiveCategory.is_active).toBe(false);

      const response = await getCategoriesRequest();
      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: inactiveCategory.id,
          }),
        ]),
      );
    });

    test("Do not list deleted categories", async () => {
      const { user } = await orchestrator.createAuthenticatedUser();

      const categoryCreated = await orchestrator.createACategory();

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
        values: [categoryCreated.id, user.id],
      });

      const response = await getCategoriesRequest();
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

    test("List root categories and subcategories", async () => {
      const parentCategory = await orchestrator.createACategory();

      const childCategory = await orchestrator.createACategory({
        parent_id: parentCategory.id,
      });

      const response = await getCategoriesRequest();
      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: parentCategory.id,
            parent_id: null,
          }),
          expect.objectContaining({
            id: childCategory.id,
            parent_id: parentCategory.id,
          }),
        ]),
      );
    });

    test("Do not expose administrative category fields", async () => {
      const categoryCreated = await orchestrator.createACategory();

      const response = await getCategoriesRequest();
      const responseBody = await response.json();

      expect(response.status).toBe(200);

      const returnedCategory = responseBody.find(
        (category: { id: string }) => category.id === categoryCreated.id,
      );

      expect(returnedCategory).toBeDefined();

      expect(returnedCategory).not.toHaveProperty("deleted_at");
      expect(returnedCategory).not.toHaveProperty("deleted_by");
    });
  });

  describe("Default user", () => {
    test("List all public categories", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const categoryCreated = await orchestrator.createACategory({
        is_active: true,
      });

      const response = await getCategoriesRequest(session.token);
      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: categoryCreated.id,
            code: categoryCreated.code,
            name: categoryCreated.name,
          }),
        ]),
      );
    });

    test("Do not list inactive categories", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const inactiveCategory = await orchestrator.createACategory({
        is_active: false,
      });

      expect(inactiveCategory.is_active).toBe(false);

      const response = await getCategoriesRequest(session.token);
      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: inactiveCategory.id,
          }),
        ]),
      );
    });

    test("Do not list deleted categories", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser();

      const categoryCreated = await orchestrator.createACategory();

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
        values: [categoryCreated.id, user.id],
      });

      const response = await getCategoriesRequest(session.token);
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
  });

  describe("Privileged user", () => {
    test("List all active and inactive categories", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:categories"],
      });

      const activeCategory = await orchestrator.createACategory({
        is_active: true,
      });

      const inactiveCategory = await orchestrator.createACategory({
        is_active: false,
      });

      const response = await getCategoriesRequest(session.token);
      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: activeCategory.id,
            is_active: true,
          }),
          expect.objectContaining({
            id: inactiveCategory.id,
            is_active: false,
          }),
        ]),
      );
    });

    test("List categories with administrative fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();

      const response = await getCategoriesRequest(session.token);
      const responseBody = await response.json();

      expect(response.status).toBe(200);

      const returnedCategory = responseBody.find(
        (category: { id: string }) => category.id === categoryCreated.id,
      );

      expect(returnedCategory).toEqual({
        id: categoryCreated.id,
        parent_id: categoryCreated.parent_id,
        code: categoryCreated.code,
        name: categoryCreated.name,
        description: categoryCreated.description,
        is_active: categoryCreated.is_active,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Do not list deleted categories", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["read:categories"],
      });

      const categoryCreated = await orchestrator.createACategory();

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
        values: [categoryCreated.id, user.id],
      });

      const response = await getCategoriesRequest(session.token);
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

    test("List categories ordered by creation date", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:categories"],
      });

      const olderCategory = await orchestrator.createACategory();
      const newerCategory = await orchestrator.createACategory();

      await database.query({
        text: `
          UPDATE
            categories
          SET
            created_at = now() - interval '1 day'
          WHERE
            id = $1
          ;
        `,
        values: [olderCategory.id],
      });

      const response = await getCategoriesRequest(session.token);
      const responseBody = await response.json();

      expect(response.status).toBe(200);

      const olderCategoryIndex = responseBody.findIndex(
        (category: { id: string }) => category.id === olderCategory.id,
      );

      const newerCategoryIndex = responseBody.findIndex(
        (category: { id: string }) => category.id === newerCategory.id,
      );

      expect(olderCategoryIndex).toBeGreaterThanOrEqual(0);
      expect(newerCategoryIndex).toBeGreaterThanOrEqual(0);

      expect(newerCategoryIndex).toBeLessThan(olderCategoryIndex);
    });
  });
});
