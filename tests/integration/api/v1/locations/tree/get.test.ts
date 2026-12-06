import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import location from "models/core/location";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/locations/tree", () => {
  describe("Anonymous users", () => {
    test("Cannot read internal locations", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/locations/tree`);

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
        `${webserver.origin}/api/v1/locations/tree`,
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
    test("Serialize nested locations recursively and omit deleted nodes", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["read:locations"],
      });
      const root = await orchestrator.createALocation();
      const child = await orchestrator.createALocation({
        parent_id: root.id,
        access_notes: "Restrito",
      });
      const grandchild = await orchestrator.createALocation({
        parent_id: child.id,
        is_active: false,
      });
      const deleted = await orchestrator.createALocation({
        parent_id: child.id,
      });
      await location.softDelete(deleted.id, user.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/locations/tree`,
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
          ...root,
          created_at: root.created_at.toISOString(),
          updated_at: root.updated_at.toISOString(),
          children: [
            {
              ...child,
              created_at: child.created_at.toISOString(),
              updated_at: child.updated_at.toISOString(),
              children: [
                {
                  ...grandchild,
                  created_at: grandchild.created_at.toISOString(),
                  updated_at: grandchild.updated_at.toISOString(),
                  children: [],
                },
              ],
            },
          ],
        },
      ]);
    });

    test("Include inactive parent and its active child in administrative tree", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:locations"],
      });
      const parent = await orchestrator.createALocation();
      const child = await orchestrator.createALocation({
        parent_id: parent.id,
      });
      const updated = await location.update(parent.id, { is_active: false });

      const response = await fetch(
        `${webserver.origin}/api/v1/locations/tree`,
        {
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe(
        "private, no-store, max-age=0",
      );
      expect(await response.json()).toEqual(
        expect.arrayContaining([
          {
            ...updated,
            created_at: updated.created_at.toISOString(),
            updated_at: updated.updated_at.toISOString(),
            children: [
              {
                ...child,
                created_at: child.created_at.toISOString(),
                updated_at: child.updated_at.toISOString(),
                children: [],
              },
            ],
          },
        ]),
      );
    });
  });
});
