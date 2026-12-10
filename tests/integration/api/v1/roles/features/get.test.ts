import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

import { featureCatalog } from "models/authorization/feature-catalog";

describe("GET /api/v1/roles/features", () => {
  describe("Anonymous user", () => {
    test("Cannot access this role operation", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/features`,
        { method: "GET" },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:roles".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Cannot access this role operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/features`,
        { method: "GET", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:roles".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Lists feature descriptions and classifications without granting them", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["read:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/roles/features`,
        { headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual(
        Object.entries(featureCatalog).map(([code, definition]) => ({
          code,
          ...definition,
        })),
      );
      expect(
        responseBody.find((entry: { code: string }) => entry.code === "banned")
          .kind,
      ).toBe("system");
      expect(
        responseBody.find((entry: { code: string }) => entry.code === "dev")
          .kind,
      ).toBe("technical");
      const current = await database.query({
        text: "SELECT features FROM users WHERE id=$1",
        values: [user.id],
      });
      expect(current.rows[0].features).toEqual(user.features);
    });
  });
});
