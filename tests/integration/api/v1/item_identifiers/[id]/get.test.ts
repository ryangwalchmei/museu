import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import webserver from "infra/webserver";
import itemIdentifier from "models/core/item-identifier";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/item_identifiers/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item identifiers", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/00000000-0000-0000-0000-000000000000`,
        { method: "GET", headers: {} },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:item_identifiers".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access item identifiers", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/00000000-0000-0000-0000-000000000000`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:item_identifiers".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Read an identifier", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_identifiers"],
      });
      const existing = await orchestrator.createItemIdentifier();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${existing.id}`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual(JSON.parse(JSON.stringify(existing)));
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });

    test("Reject missing identifier", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_identifiers"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${randomUUID()}`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Identificador do item não encontrado.",
        action: "Verifique se o identificador está correto.",
        status_code: 404,
      });
    });

    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_identifiers"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/invalid`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo id é inválido.",
        action: "Informe um UUID válido para id.",
        status_code: 400,
      });
    });

    test("Hide deleted identifier", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_identifiers"],
      });
      const existing = await orchestrator.createItemIdentifier();
      await itemIdentifier.softDelete(
        existing.id,
        user.id,
        "Exclusão de teste",
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${existing.id}`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Identificador do item não encontrado.",
        action: "Verifique se o identificador está correto.",
        status_code: 404,
      });
    });

    test("Public item permission does not grant detail access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items:public"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${randomUUID()}`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:item_identifiers".',
        status_code: 403,
      });
    });
  });
});
