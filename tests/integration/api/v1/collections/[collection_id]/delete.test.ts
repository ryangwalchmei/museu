import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator/";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("DELETE /api/v1/collections/:collection_id", () => {
  describe("Anonymous user", () => {
    test("With a valid id", async () => {
      const collectionCreated = await orchestrator.createACollection();
      const response = await fetch(
        `${webserver.origin}/api/v1/collections/${collectionCreated.id}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: "Exclusão de teste" }),
        },
      );
      expect(response.status).toBe(403);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "remove:collections".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("With a valid id", async () => {
      const collectionCreated = await orchestrator.createACollection();
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await fetch(
        `${webserver.origin}/api/v1/collections/${collectionCreated.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      expect(response.status).toBe(403);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "remove:collections".',
        status_code: 403,
      });
    });
  });

  describe("Priviliged user", () => {
    test("With a valid id", async () => {
      const collectionCreated = await orchestrator.createACollection();
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["remove:collections"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/collections/${collectionCreated.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(responseBody).toEqual(
        JSON.parse(
          JSON.stringify({
            deleted_at: responseBody.deleted_at,
            updated_at: responseBody.updated_at,
            created_at: collectionCreated.created_at,
            deleted_by: user.id,
            description: collectionCreated.description,
            id: collectionCreated.id,
            is_active: false,
            name: collectionCreated.name,
          }),
        ),
      );

      expect(responseBody.deleted_at >= responseBody.created_at).toBe(true);
      expect(responseBody.deleted_at >= responseBody.updated_at).toBe(true);
    });
  });
});
