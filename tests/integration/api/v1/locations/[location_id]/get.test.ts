import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import webserver from "infra/webserver";
import location from "models/core/location";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/locations/:location_id", () => {
  describe("Anonymous users", () => {
    test("Cannot read internal locations", async () => {
      const item = await orchestrator.createALocation();
      const response = await fetch(
        `${webserver.origin}/api/v1/locations/${item.id}`,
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
      const item = await orchestrator.createALocation();
      const response = await fetch(
        `${webserver.origin}/api/v1/locations/${item.id}`,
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
    test.each([true, false])(
      "Read existing location (active=%s)",
      async (is_active) => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["read:locations"],
        });
        const item = await orchestrator.createALocation({
          is_active,
          access_notes: "Restrito",
        });
        const response = await fetch(
          `${webserver.origin}/api/v1/locations/${item.id}`,
          {
            headers: { Cookie: `session_id=${session.token}` },
          },
        );

        expect(response.status).toBe(200);
        expect(response.headers.get("Cache-Control")).toBe(
          "private, no-store, max-age=0",
        );
        expect(await response.json()).toEqual({
          ...item,
          created_at: item.created_at.toISOString(),
          updated_at: item.updated_at.toISOString(),
        });
      },
    );

    test("Reject invalid UUID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:locations"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/locations/INVALID`,
        {
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        name: "ValidationError",
        message: "Identificador da localização é inválido.",
        action: "Informe um identificador válido para a localização.",
        status_code: 400,
      });
    });

    test("Return 404 for missing location", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:locations"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/locations/${randomUUID()}`,
        {
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        name: "NotFoundError",
        message: "Localização não encontrada.",
        action: "Verifique se o identificador da localização está correto.",
        status_code: 404,
      });
    });

    test("Return 404 for deleted location", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["read:locations"],
      });
      const item = await orchestrator.createALocation();
      await location.softDelete(item.id, user.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/locations/${item.id}`,
        {
          headers: { Cookie: `session_id=${session.token}` },
        },
      );

      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        name: "NotFoundError",
        message: "Localização não encontrada.",
        action: "Verifique se o identificador da localização está correto.",
        status_code: 404,
      });
    });
  });
});
