import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

let collectionCreated1 = {};
let collectionCreated2 = {};
let collectionCreated3 = {};

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();

  collectionCreated1 = await orchestrator.createACollection();
  collectionCreated2 = await orchestrator.createACollection();
  collectionCreated3 = await orchestrator.createACollection();
});

describe("GET /api/v1/collections", () => {
  describe("Anonymous user", () => {
    test("List all public collections", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/collections`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toMatchObject(
        JSON.parse(
          JSON.stringify([
            collectionCreated3,
            collectionCreated2,
            collectionCreated1,
          ]),
        ),
      );
    });
  });

  describe("Default user", () => {
    test("List all public collections", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/collections`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toMatchObject(
        JSON.parse(
          JSON.stringify([
            collectionCreated3,
            collectionCreated2,
            collectionCreated1,
          ]),
        ),
      );
    });
  });
});
