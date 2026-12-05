import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import itemIdentifier from "models/core/item-identifier";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/item_identifiers", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item identifiers", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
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
        `${webserver.origin}/api/v1/item_identifiers`,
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
    test("List identifiers with exact output", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_identifiers"],
      });
      const item = await orchestrator.createCollectionItem();
      const existing = await orchestrator.createItemIdentifier({
        item_id: item.id,
      });
      await orchestrator.createItemIdentifier();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers?item_id=${item.id}`,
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
      expect(responseBody).toEqual([JSON.parse(JSON.stringify(existing))]);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });

    test("Filter by type and value without interpreting wildcard characters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_identifiers"],
      });
      const item = await orchestrator.createCollectionItem();
      const existing = await orchestrator.createItemIdentifier({
        item_id: item.id,
        identifier_type: "Antigo",
        value: "COD%_1",
      });
      await orchestrator.createItemIdentifier({
        item_id: item.id,
        identifier_type: "Outro",
        value: "COD%_1",
      });
      await orchestrator.createItemIdentifier({
        item_id: item.id,
        identifier_type: "Antigo",
        value: "CODX1",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers?item_id=${item.id}&identifier_type=ANTIGO&search=%25_`,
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
      expect(responseBody).toEqual([JSON.parse(JSON.stringify(existing))]);
    });

    test("Exclude logically deleted identifiers", async () => {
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
        `${webserver.origin}/api/v1/item_identifiers?item_id=${existing.item_id}`,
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
      expect(responseBody).toEqual([]);
    });

    test("Public item permission does not grant identifier access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:collection_items:public"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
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

    test("Reject repeated item_id query parameters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_identifiers"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers?item_id=x&item_id=y`,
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
        message: "O campo item_id é inválido.",
        action: "Informe um UUID válido para item_id.",
        status_code: 400,
      });
    });

    test("Reject repeated identifier_type query parameters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_identifiers"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers?identifier_type=x&identifier_type=y`,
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
        message: "O filtro identifier_type é inválido.",
        action: "Informe um texto válido para o filtro.",
        status_code: 400,
      });
    });

    test("Reject repeated search query parameters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_identifiers"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers?search=x&search=y`,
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
        message: "O filtro search é inválido.",
        action: "Informe um texto válido para o filtro.",
        status_code: 400,
      });
    });
  });
});
