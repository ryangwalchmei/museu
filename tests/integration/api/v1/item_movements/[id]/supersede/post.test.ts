import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/item_movements/00000000-0000-0000-0000-000000000001/supersede", () => {
  describe("Anonymous user", () => {
    test("Should not be able to supersede item movements", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements/00000000-0000-0000-0000-000000000001/supersede`,
        { method: "POST" },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "supersede:item_movements".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to supersede item movements", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements/00000000-0000-0000-0000-000000000001/supersede`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "supersede:item_movements".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Correct a movement in the same sequence position and retain the original", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["supersede:item_movements"],
      });
      const movement = await orchestrator.createItemMovement();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements/${movement.id}/supersede`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            notes: "Informação corrigida",
            justification: "Correção de digitação",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(movement)),
        id: expect.any(String),
        notes: "Informação corrigida",
        supersedes_id: movement.id,
        authorized_by: user.id,
        created_by: user.id,
        updated_by: user.id,
        created_at: expect.any(String),
        updated_at: expect.any(String),
      });
    });
    test("Reject a correction that breaks the next movement origin", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["supersede:item_movements"],
      });
      const movement = await orchestrator.createItemMovement({
        moved_at: "2026-01-01T12:00:00Z",
      });
      await orchestrator.createItemMovement({
        item_id: movement.item_id,
        moved_at: "2026-01-02T12:00:00Z",
      });
      const destination = await orchestrator.createALocation();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements/${movement.id}/supersede`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            to_location_id: destination.id,
            justification: "Destino incorreto",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo dados é inválido.",
        action:
          "A retificação deve preservar a origem e a ordem cronológica do movimento seguinte.",
        status_code: 400,
      });
    });
  });
});
