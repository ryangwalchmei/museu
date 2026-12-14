import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/roles", () => {
  describe("Anonymous user", () => {
    test("Cannot access this role operation", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/roles`, {
        method: "GET",
      });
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
      const response = await fetch(`${webserver.origin}/api/v1/roles`, {
        method: "GET",
        headers: { Cookie: `session_id=${session.token}` },
      });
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
    test("Lists the initial roles without assigning them to existing accounts", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["read:roles"],
      });
      const stored = await database.query({
        text: "SELECT * FROM roles ORDER BY is_system DESC, name ASC, id ASC",
        values: [],
      });
      const response = await fetch(`${webserver.origin}/api/v1/roles`, {
        headers: { Cookie: `session_id=${session.token}` },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual(
        stored.rows.map((entry) => ({
          id: entry.id,
          code: entry.code,
          name: entry.name,
          description: entry.description,
          features: entry.features,
          is_system: true,
          created_at: entry.created_at.toISOString(),
          updated_at: entry.updated_at.toISOString(),
        })),
      );
      expect(
        responseBody.map((entry: { code: string }) => entry.code).sort(),
      ).toEqual(["administrator", "developer", "standard"]);
      expect(
        responseBody.find(
          (entry: { code: string }) => entry.code === "standard",
        ).features,
      ).toEqual([
        "create:session",
        "read:session",
        "read:collections",
        "read:categories:public",
        "read:materials:public",
      ]);
      const administrator = responseBody.find(
        (entry: { code: string }) => entry.code === "administrator",
      );
      expect(administrator.features).not.toContain("dev");
      expect(administrator.features).not.toContain("create:migrations");
      expect(administrator.features).not.toContain("banned");
      expect(
        responseBody.find(
          (entry: { code: string }) => entry.code === "developer",
        ).features,
      ).toContain("dev");
      const current = await database.query({
        text: "SELECT features FROM users WHERE id=$1",
        values: [user.id],
      });
      expect(current.rows[0].features).toEqual(user.features);
    });
  });
});
