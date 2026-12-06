import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import location from "models/core/location";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/locations", () => {
  describe("Anonymous users", () => {
    test("cannot read internal locations", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/locations`);
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ name: "ForbiddenError" });
    });
  });

  describe("Default users", () => {
    test("Default users cannot read internal locations", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/locations`, {
        headers: { Cookie: `session_id=${session.token}` },
      });
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ name: "ForbiddenError" });
    });
  });

  describe("Privileged users", () => {
    test("Privileged users can read active and inactive locations, excluding deleted ones", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["read:locations"],
      });
      const active = await orchestrator.createALocation();
      const inactive = await orchestrator.createALocation({ is_active: false });
      const deleted = await orchestrator.createALocation();
      await location.softDelete(deleted.id, user.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(`${webserver.origin}/api/v1/locations`, {
        headers: { Cookie: `session_id=${session.token}` },
      });
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe(
        "private, no-store, max-age=0",
      );
      const body = await response.json();
      expect(body).toHaveLength(2);
      expect(body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: active.id,
            address: active.address,
            access_notes: active.access_notes,
          }),
          expect.objectContaining({ id: inactive.id, is_active: false }),
        ]),
      );
    });
  });
});
