import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import type { Material } from "models/core/material";
import material from "models/core/material";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/materials", () => {
  describe("Anonymous user", () => {
    test("Should list only active materials", async () => {
      const materialCreated = await orchestrator.createAMaterial({
        is_active: true,
      });
      const inactive = await orchestrator.createAMaterial({ is_active: false });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: materialCreated.id }),
        ]),
      );
      expect(responseBody).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ id: inactive.id })]),
      );
      expect(
        responseBody.find((item: Material) => item.id === materialCreated.id),
      ).toEqual({
        id: materialCreated.id,
        name: materialCreated.name,
        description: materialCreated.description,
        reference_uri: materialCreated.reference_uri,
        is_active: true,
      });
    });
  });

  describe("Default user", () => {
    test("Should list only active materials", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const materialCreated = await orchestrator.createAMaterial({
        is_active: true,
      });
      const inactive = await orchestrator.createAMaterial({ is_active: false });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
      });

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: materialCreated.id }),
        ]),
      );
      expect(responseBody).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ id: inactive.id })]),
      );
      expect(
        responseBody.find((item: Material) => item.id === materialCreated.id),
      ).toEqual({
        id: materialCreated.id,
        name: materialCreated.name,
        description: materialCreated.description,
        reference_uri: materialCreated.reference_uri,
        is_active: true,
      });
    });
  });

  describe("Privileged user", () => {
    test("List active and inactive materials", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial({
        is_active: false,
      });

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
      });

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).toEqual(
        expect.arrayContaining([
          {
            ...materialCreated,
            created_at: materialCreated.created_at.toISOString(),
            updated_at: materialCreated.updated_at.toISOString(),
          },
        ]),
      );
    });

    test("Exclude inactive with filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial({
        is_active: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials?include_inactive=false`,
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

      expect(responseBody).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: materialCreated.id }),
        ]),
      );
    });

    test("Exclude deleted materials", async () => {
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

      const response = await fetch(`${webserver.origin}/api/v1/materials`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
      });

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: materialCreated.id }),
        ]),
      );
    });

    test("Search by partial case insensitive name", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:materials"],
      });

      const materialCreated = await orchestrator.createAMaterial({
        name: "Madeira de teste",
      });
      const other = await orchestrator.createAMaterial({
        name: "Metal de teste",
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials?search=MADEIRA`,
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

      expect(responseBody).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: materialCreated.id }),
        ]),
      );
      expect(responseBody).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ id: other.id })]),
      );
    });

    test("Public cannot include inactive materials", async () => {
      const materialCreated = await orchestrator.createAMaterial({
        is_active: false,
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials?include_inactive=true`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        },
      );

      const responseBody = await response.json();

      expect(response.status).toBe(200);

      expect(responseBody).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: materialCreated.id }),
        ]),
      );
    });

    test("Reject invalid status filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:materials"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials?include_inactive=invalid`,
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
        message: "Filtro de materiales inativos é inválido.",
        action: "Informe true ou false para include_inactive.",
        status_code: 400,
      });
    });

    test("Reject repeated search parameters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:materials"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/materials?search=a&search=b`,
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
        message: "Termo de pesquisa inválido.",
        action: "Informe um texto válido para pesquisa.",
        status_code: 400,
      });
    });
  });
});
