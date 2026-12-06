import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import material from "models/core/material";
import { randomUUID } from "node:crypto";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/materials/:material_id", () => {
  describe("Anonymous user", () => {
    test("Should be able to read an active material", async () => {
      const materialCreated = await orchestrator.createAMaterial({
        is_active: true,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        id: materialCreated.id,
        name: materialCreated.name,
        description: materialCreated.description,
        reference_uri: materialCreated.reference_uri,
        is_active: true,
      });
    });
  });

  describe("Default user", () => {
    test("Should be able to read an active material", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const materialCreated = await orchestrator.createAMaterial({
        is_active: true,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        id: materialCreated.id,
        name: materialCreated.name,
        description: materialCreated.description,
        reference_uri: materialCreated.reference_uri,
        is_active: true,
      });
    });
  });

  describe("Privileged user", () => {
    test("Read inactive material", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial({
        is_active: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        ...materialCreated,
        created_at: materialCreated.created_at.toISOString(),
        updated_at: materialCreated.updated_at.toISOString(),
      });
    });

    test("Read active material", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial();

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual({
        ...materialCreated,
        created_at: materialCreated.created_at.toISOString(),
        updated_at: materialCreated.updated_at.toISOString(),
      });
    });

    test("Public cannot read inactive material", async () => {
      const materialCreated = await orchestrator.createAMaterial({
        is_active: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${materialCreated.id}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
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

    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:materials"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/INVALID-ID`,
        {
          method: "GET",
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
        features: ["read:materials"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${randomUUID()}`,
        {
          method: "GET",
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
        features: ["read:materials"],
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
          method: "GET",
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
  });
});
