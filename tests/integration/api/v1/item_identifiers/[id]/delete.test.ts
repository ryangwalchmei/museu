import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import database from "infra/database";
import webserver from "infra/webserver";
import itemIdentifier from "models/core/item-identifier";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("DELETE /api/v1/item_identifiers/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access item identifiers", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/00000000-0000-0000-0000-000000000000`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {},
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "delete:item_identifiers".',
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
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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
          'Verifique se seu usuário possui a feature "delete:item_identifiers".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Reject deletion without a reason and preserve the record", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_identifiers"],
      });
      const existing = await orchestrator.createItemIdentifier();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${existing.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: " " }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Justificativa obrigatória.",
        action: "Informe o motivo da operação.",
        status_code: 400,
      });
      expect(await itemIdentifier.findOneById(existing.id)).toEqual(existing);
    });

    test("Soft delete and record the responsible user", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_identifiers"],
      });
      const existing = await orchestrator.createItemIdentifier();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${existing.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.text();
      expect(response.status).toBe(204);
      expect(responseBody).toEqual("");
      const result = await database.query({
        text: "SELECT * FROM item_identifiers WHERE id = $1",
        values: [existing.id],
      });
      expect(result.rows).toEqual([
        {
          ...existing,
          deleted_at: expect.any(Date),
          deleted_by: user.id,
          updated_at: expect.any(Date),
        },
      ]);
    });

    test("Reject repeated deletion", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_identifiers"],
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
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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

    test("Reject missing identifier", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:item_identifiers"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${randomUUID()}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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
        features: ["delete:item_identifiers"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/invalid`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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

    test("Read permission does not grant delete access", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:item_identifiers"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers/${randomUUID()}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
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
          'Verifique se seu usuário possui a feature "delete:item_identifiers".',
        status_code: 403,
      });
    });
  });
});
