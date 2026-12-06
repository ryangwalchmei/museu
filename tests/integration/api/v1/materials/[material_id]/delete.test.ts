import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import type { Material } from "models/core/material";
import material from "models/core/material";
import { randomUUID } from "node:crypto";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("DELETE /api/v1/materials/:material_id", () => {
  describe("Anonymous user", () => {
    test("Should not be able to delete a material", async () => {
      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
          },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "delete:materials".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to delete a material", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);

      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "delete:materials".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:materials"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/INVALID-ID`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);

      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Identificador do material é inválido.",
        action: "Informe um identificador válido para o material.",
        status_code: 400,
      });
    });

    test("Material not found", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:materials"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${randomUUID()}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Material não encontrado.",
        action: "Verifique se o identificador do material está correto.",
        status_code: 404,
      });
    });

    test("Reject deleted material", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();
      const { user: deletingUser } = await orchestrator.createAuthenticatedUser(
        { features: ["delete:materials"] },
      );
      await material.softDelete(materialCreated.id, deletingUser.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(404);

      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Material não encontrado.",
        action: "Verifique se o identificador do material está correto.",
        status_code: 404,
      });
    });

    test("Delete material with is_active true", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial({
        is_active: true,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );

      expect(response.status).toBe(204);

      expect(await response.text()).toBe("");

      const stored = await database.query<Material>({
        text: `SELECT * FROM materials WHERE id = $1;`,
        values: [materialCreated.id],
      });
      expect(stored.rowCount).toBe(1);
      expect(stored.rows[0]).toEqual({
        ...materialCreated,
        is_active: false,
        deleted_at: expect.any(Date),
        deleted_by: user.id,
        updated_at: expect.any(Date),
      });
      expect(stored.rows[0].updated_at).toEqual(stored.rows[0].deleted_at);
    });

    test("Delete material with is_active false", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial({
        is_active: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "DELETE",
          body: JSON.stringify({ reason: "Exclusão de teste" }),
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );

      expect(response.status).toBe(204);

      expect(await response.text()).toBe("");

      const stored = await database.query<Material>({
        text: `SELECT * FROM materials WHERE id = $1;`,
        values: [materialCreated.id],
      });
      expect(stored.rowCount).toBe(1);
      expect(stored.rows[0]).toEqual({
        ...materialCreated,
        is_active: false,
        deleted_at: expect.any(Date),
        deleted_by: user.id,
        updated_at: expect.any(Date),
      });
      expect(stored.rows[0].updated_at).toEqual(stored.rows[0].deleted_at);
    });
  });
});
