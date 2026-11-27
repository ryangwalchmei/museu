import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator/";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("PATCH /api/v1/collections/:collection_id", () => {
  describe("Anonymous user", () => {
    test("Trying change any collection's data", async () => {
      const collectionCreated = await orchestrator.createACollection();
      const response = await fetch(
        `${webserver.origin}/api/v1/collections/${collectionCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            description: "lorem ipsum",
          }),
        },
      );
      expect(response.status).toBe(403);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:collections".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Trying change any collection's data", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const collectionCreated = await orchestrator.createACollection();
      const response = await fetch(
        `${webserver.origin}/api/v1/collections/${collectionCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            description: "lorem ipsum",
          }),
        },
      );
      const responseBody = await response.json();

      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:collections".',
        status_code: 403,
      });
    });
  });

  describe("Priviliged user", () => {
    test("Trying change any collection's data", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collections", "update:collections"],
      });
      const collectionCreated = await orchestrator.createACollection();
      const response = await fetch(
        `${webserver.origin}/api/v1/collections/${collectionCreated.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            description: "lorem ipsum",
          }),
        },
      );
      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(responseBody.description).toBe("lorem ipsum");
    });
  });
});
