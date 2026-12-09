import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/status", () => {
  describe("Anonymous user", () => {
    test("Retrieving current system status", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/status`);

      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(responseBody.status).toBe("operational");
      expect(responseBody.dependencies.application.status).toBe("operational");
      expect(responseBody.dependencies.database.status).toBe("operational");
      expect(responseBody.dependencies.email).toEqual({
        status: "operational",
        response_time_ms: expect.any(Number),
      });
      expect(responseBody.dependencies.storage).toEqual({
        status: "operational",
        response_time_ms: expect.any(Number),
      });
      expect(responseBody.dependencies.application).not.toHaveProperty(
        "version",
      );
      expect(responseBody.updated_at).toBeDefined();

      const parseUpdated_at = new Date(responseBody.updated_at).toISOString();
      expect(responseBody.updated_at).toEqual(parseUpdated_at);

      expect(responseBody.dependencies.database).not.toHaveProperty("version");

      expect(responseBody.dependencies.database.max_connections).toBeDefined();
      expect(typeof responseBody.dependencies.database.max_connections).toBe(
        "number",
      );

      expect(
        responseBody.dependencies.database.opened_connections,
      ).toBeDefined();
      expect(
        responseBody.dependencies.database.opened_connections,
      ).toBeGreaterThanOrEqual(1);
    });
  });

  describe("Default user", () => {
    test("Retrieving current system status", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await fetch(`${webserver.origin}/api/v1/status`, {
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
      });

      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(responseBody.status).toBe("operational");
      expect(responseBody.dependencies.application.status).toBe("operational");
      expect(responseBody.dependencies.database.status).toBe("operational");
      expect(responseBody.dependencies.email).toEqual({
        status: "operational",
        response_time_ms: expect.any(Number),
      });
      expect(responseBody.dependencies.storage).toEqual({
        status: "operational",
        response_time_ms: expect.any(Number),
      });
      expect(responseBody.dependencies.application).not.toHaveProperty(
        "version",
      );
      expect(responseBody.updated_at).toBeDefined();

      const parseUpdated_at = new Date(responseBody.updated_at).toISOString();
      expect(responseBody.updated_at).toEqual(parseUpdated_at);

      expect(responseBody.dependencies.database).not.toHaveProperty("version");

      expect(responseBody.dependencies.database.max_connections).toBeDefined();
      expect(typeof responseBody.dependencies.database.max_connections).toBe(
        "number",
      );

      expect(
        responseBody.dependencies.database.opened_connections,
      ).toBeDefined();
      expect(
        responseBody.dependencies.database.opened_connections,
      ).toBeGreaterThanOrEqual(1);
    });
  });

  describe("Privileged user", () => {
    test("Retrieving current system status", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:status:all"],
      });

      const response = await fetch(`${webserver.origin}/api/v1/status`, {
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
      });

      const responseBody = await response.json();

      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(responseBody.status).toBe("operational");
      expect(responseBody.dependencies.application.status).toBe("operational");
      expect(responseBody.dependencies.database.status).toBe("operational");
      expect(responseBody.dependencies.email).toEqual({
        status: "operational",
        response_time_ms: expect.any(Number),
        protocol: "SMTP",
      });
      expect(responseBody.dependencies.storage).toEqual({
        status: "operational",
        response_time_ms: expect.any(Number),
        protocol: "S3",
        region: process.env.STORAGE_REGION,
      });
      expect(responseBody.dependencies.application.version).toBeDefined();
      expect(responseBody.updated_at).toBeDefined();

      const parseUpdated_at = new Date(responseBody.updated_at).toISOString();
      expect(responseBody.updated_at).toEqual(parseUpdated_at);

      expect(responseBody.dependencies.database.version).toBeDefined();
      expect(responseBody.dependencies.database.version).toBe("16.6");

      expect(responseBody.dependencies.database.max_connections).toBeDefined();
      expect(typeof responseBody.dependencies.database.max_connections).toBe(
        "number",
      );

      expect(
        responseBody.dependencies.database.opened_connections,
      ).toBeDefined();
      expect(
        responseBody.dependencies.database.opened_connections,
      ).toBeGreaterThanOrEqual(1);
    });
  });
});
