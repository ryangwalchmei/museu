import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import location from "models/core/location";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/locations/roots", () => {
  describe("Anonymous users", () => {
    test("Cannot read internal locations", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/locations/roots`,
      );

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:locations".',
        status_code: 403,
      });
    });
  });

  describe("Default users", () => {
    test("Cannot read internal locations", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/locations/roots`,
        {
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:locations".',
        status_code: 403,
      });
    });
  });

  describe("Privileged users", () => {
    test("Return only non-deleted roots, including inactive roots, ordered by name", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["read:locations"],
      });
      const root = await orchestrator.createALocation({ name: "Zulu" });
      const inactive = await orchestrator.createALocation({
        name: "Alpha",
        is_active: false,
      });
      await orchestrator.createALocation({ parent_id: root.id });
      const deleted = await orchestrator.createALocation();
      await location.softDelete(deleted.id, user.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/locations/roots`,
        {
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe(
        "private, no-store, max-age=0",
      );
      expect(await response.json()).toEqual([
        {
          ...inactive,
          created_at: inactive.created_at.toISOString(),
          updated_at: inactive.updated_at.toISOString(),
        },
        {
          ...root,
          created_at: root.created_at.toISOString(),
          updated_at: root.updated_at.toISOString(),
        },
      ]);
    });
  });
});
