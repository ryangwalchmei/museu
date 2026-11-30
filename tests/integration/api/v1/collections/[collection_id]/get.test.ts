import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/collections/:collection_id", () => {
  describe("Anonymous user", () => {
    test("reatriving a collection", async () => {
      const collectionCreated = await orchestrator.createACollection();

      const response = await fetch(
        `${webserver.origin}/api/v1/collections/${collectionCreated.id}`,
        {
          headers: {
            "Content-Type": "application/json",
          },
        },
      );

      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(responseBody).toEqual(
        JSON.parse(JSON.stringify(collectionCreated)),
      );
    });
  });

  describe("Default user", () => {
    test("reatriving a collection", async () => {
      const collectionCreated = await orchestrator.createACollection();
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await fetch(
        `${webserver.origin}/api/v1/collections/${collectionCreated.id}`,
        {
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );

      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(responseBody).toEqual(
        JSON.parse(JSON.stringify(collectionCreated)),
      );
    });
  });

  describe("Privileged user", () => {
    test("reatriving a collection", async () => {
      const collectionCreated = await orchestrator.createACollection();
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collections"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/collections/${collectionCreated.id}`,
        {
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );

      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(responseBody).toEqual(
        JSON.parse(JSON.stringify(collectionCreated)),
      );
    });
  });
});
