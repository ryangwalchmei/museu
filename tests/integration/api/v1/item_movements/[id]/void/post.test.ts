import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/item_movements/00000000-0000-0000-0000-000000000001/void", () => {
  describe("Anonymous user", () => {
    test("Should not be able to void item movements", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements/00000000-0000-0000-0000-000000000001/void`,
        { method: "POST" },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "void:item_movements".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to void item movements", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements/00000000-0000-0000-0000-000000000001/void`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "void:item_movements".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Invalidate the latest movement while retaining its history", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["void:item_movements"],
      });
      const movement = await orchestrator.createItemMovement();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements/${movement.id}/void`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Registro duplicado" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(movement)),
        voided_at: expect.any(String),
        voided_by: user.id,
        void_reason: "Registro duplicado",
        updated_by: user.id,
        updated_at: expect.any(String),
      });
    });
    test("Read permission does not grant invalidation access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_movements"],
      });
      const movement = await orchestrator.createItemMovement();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements/${movement.id}/void`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Registro duplicado" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "void:item_movements".',
        status_code: 403,
      });
    });
    test("Reject invalidation of an earlier movement", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["void:item_movements"],
      });
      const movement = await orchestrator.createItemMovement({
        moved_at: "2026-01-01T12:00:00Z",
      });
      await orchestrator.createItemMovement({
        item_id: movement.item_id,
        moved_at: "2026-01-02T12:00:00Z",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements/${movement.id}/void`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Registro incorreto" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo id é inválido.",
        action:
          "Invalide apenas o último movimento válido ou retifique o registro preservando a continuidade.",
        status_code: 400,
      });
    });
  });
});
