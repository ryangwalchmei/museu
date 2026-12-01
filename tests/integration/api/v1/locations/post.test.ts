import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import { randomUUID } from "node:crypto";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

async function createLocationRequest(
  body: Record<string, unknown>,
  sessionToken?: string,
) {
  return fetch(`${webserver.origin}/api/v1/locations`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(sessionToken && {
        Cookie: `session_id=${sessionToken}`,
      }),
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/v1/locations", () => {
  describe("Anonymous user", () => {
    test("Should not be able to create a location", async () => {
      const response = await createLocationRequest({
        code: "ANONYMOUS",
        name: "Localização de Teste",
        location_type: "room",
        description: "Descrição da localização de teste.",
        is_active: true,
      });

      const responseBody = await response.json();

      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:locations".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to create a location", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();

      const response = await createLocationRequest(
        {
          code: "DEFAULT",
          name: "Localização de Teste",
          location_type: "room",
          description: "Descrição da localização de teste.",
          is_active: true,
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:locations".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Create a root location", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:locations"],
      });

      const response = await createLocationRequest(
        {
          code: "ROOT",
          name: "Root Location",
          location_type: "room",
          description: "Description of the root location.",
          address: "Rua do Museu, 123",
          access_notes: "Entrada principal.",
          is_active: true,
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        parent_id: null,
        code: "ROOT",
        name: "Root Location",
        location_type: "room",
        description: "Description of the root location.",
        is_active: true,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
        address: "Rua do Museu, 123",
        access_notes: "Entrada principal.",
      });
    });

    test("Create a sublocation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:locations"],
      });

      const parentLocation = await orchestrator.createALocation({
        code: "PARENT",
        name: "Parent Location",
        location_type: "room",
        is_active: true,
      });

      const response = await createLocationRequest(
        {
          parent_id: parentLocation.id,
          code: "SUBLOCATION",
          name: "Sublocation",
          location_type: "room",
          description: "Description of the sublocation.",
          is_active: true,
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        parent_id: parentLocation.id,
        code: "SUBLOCATION",
        name: "Sublocation",
        location_type: "room",
        description: "Description of the sublocation.",
        is_active: true,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
        address: null,
        access_notes: null,
      });
    });

    test("Create an inactive location", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:locations"],
      });

      const response = await createLocationRequest(
        {
          code: "INACTIVE",
          name: "Inactive Location",
          location_type: "room",
          is_active: false,
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(201);
      expect(responseBody).toMatchObject({
        code: "INACTIVE",
        is_active: false,
      });
    });

    test("Create a location without description", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:locations"],
      });

      const response = await createLocationRequest(
        {
          code: "NO-DESCRIPTION",
          name: "Location Without Description",
          location_type: "room",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(201);
      expect(responseBody.description).toBeNull();
    });

    test("Create a location without is_active", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:locations"],
      });

      const response = await createLocationRequest(
        {
          code: "DEFAULT-STATUS",
          name: "Default Status Location",
          location_type: "room",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(201);
      expect(responseBody.is_active).toBe(true);
    });

    test("Create a location with lowercase code", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:locations"],
      });

      const response = await createLocationRequest(
        {
          code: "lowercase-code",
          name: "Lowercase Code Location",
          location_type: "room",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(201);
      expect(responseBody.code).toBe("LOWERCASE-CODE");
    });

    test("Create a location with duplicated code", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:locations"],
      });

      await orchestrator.createALocation({
        code: "DUPLICATED",
      });

      const response = await createLocationRequest(
        {
          code: "DUPLICATED",
          name: "Duplicated Location",
          location_type: "room",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O código informado já está em uso.",
        action: "Insira um código diferente para a localização.",
        status_code: 400,
      });
    });

    test("Create a location with non-existent parent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:locations"],
      });

      const response = await createLocationRequest(
        {
          parent_id: randomUUID(),
          code: "NON-EXISTENT-PARENT",
          name: "Location Without Parent",
          location_type: "room",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Localização pai não encontrada.",
        action: "Selecione uma localização pai existente.",
        status_code: 400,
      });
    });

    test("Create a location with inactive parent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:locations"],
      });

      const parentLocation = await orchestrator.createALocation({
        code: "INACTIVE-PARENT",
        is_active: false,
      });

      const response = await createLocationRequest(
        {
          parent_id: parentLocation.id,
          code: "INACTIVE-CHILD",
          name: "Child of Inactive Location",
          location_type: "room",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "A localização pai está inativa.",
        action: "Selecione uma localização pai ativa.",
        status_code: 400,
      });
    });

    test("Create a location with deleted parent", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["create:locations"],
      });

      const parentLocation = await orchestrator.createALocation({
        code: "DELETED-PARENT",
        is_active: true,
      });

      await database.query({
        text: `
          UPDATE
            locations
          SET
            deleted_at = now(),
            deleted_by = $2,
            is_active = false,
            updated_at = now()
          WHERE
            id = $1
          ;
        `,
        values: [parentLocation.id, user.id],
      });

      const response = await createLocationRequest(
        {
          parent_id: parentLocation.id,
          code: "DELETED-CHILD",
          name: "Child of Deleted Location",
          location_type: "room",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Localização pai não encontrada.",
        action: "Selecione uma localização pai existente.",
        status_code: 400,
      });
    });

    test("Create a location with a previously deleted code", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["create:locations"],
      });

      const deletedLocation = await orchestrator.createALocation({
        code: "DELETED-CODE",
      });

      await database.query({
        text: `
          UPDATE
            locations
          SET
            deleted_at = now(),
            deleted_by = $2,
            is_active = false,
            updated_at = now()
          WHERE
            id = $1
          ;
        `,
        values: [deletedLocation.id, user.id],
      });

      const response = await createLocationRequest(
        {
          code: "DELETED-CODE",
          name: "Location With Previously Deleted Code",
          location_type: "room",
        },
        session.token,
      );

      const responseBody = await response.json();

      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O código informado já está em uso.",
        action: "Insira um código diferente para a localização.",
        status_code: 400,
      });
    });

    describe("Input validation", () => {
      test.each([
        {
          scenario: "without code",
          input: { code: undefined },
          message: "Código da localização é obrigatório.",
          action: "Insira um código para a localização.",
        },
        {
          scenario: "with empty code",
          input: { code: "" },
          message: "Código da localização é obrigatório.",
          action: "Insira um código para a localização.",
        },
        {
          scenario: "with whitespace code",
          input: { code: "   " },
          message: "Código da localização é obrigatório.",
          action: "Insira um código para a localização.",
        },
        {
          scenario: "with code longer than 30 characters",
          input: { code: "A".repeat(31) },
          message: "Código da localização não pode ter mais de 30 caracteres.",
          action: "Reduza o tamanho do código da localização.",
        },
        {
          scenario: "with invalid code",
          input: { code: "INVALID_CODE@" },
          message: "Código da localização possui caracteres inválidos.",
          action: "Utilize apenas letras, números e hífens.",
        },
        {
          scenario: "without name",
          input: { name: undefined },
          message: "Nome da localização é obrigatório.",
          action: "Insira um nome válido para a localização.",
        },
        {
          scenario: "with empty name",
          input: { name: "" },
          message: "Nome da localização é obrigatório.",
          action: "Insira um nome válido para a localização.",
        },
        {
          scenario: "with whitespace name",
          input: { name: "   " },
          message: "Nome da localização é obrigatório.",
          action: "Insira um nome válido para a localização.",
        },
        {
          scenario: "with name longer than 150 characters",
          input: { name: "A".repeat(151) },
          message: "Nome da localização não pode ter mais de 150 caracteres.",
          action: "Reduza o tamanho do nome da localização.",
        },
        {
          scenario: "without location type",
          input: { location_type: undefined },
          message: "Tipo da localização é obrigatório.",
          action: "Informe um tipo para a localização.",
        },
        {
          scenario: "with invalid location type",
          input: { location_type: "invalid" },
          message: "Tipo da localização é inválido.",
          action: "Selecione um tipo de localização válido.",
        },
        {
          scenario: "with invalid address",
          input: { address: 123 },
          message: 'Campo "Endereço" da localização é inválido.',
          action: "Informe um texto válido ou não preencha esse campo.",
        },
        {
          scenario: "with invalid access notes",
          input: { access_notes: 123 },
          message: 'Campo "Observações de acesso" da localização é inválido.',
          action: "Informe um texto válido ou não preencha esse campo.",
        },
        {
          scenario: "with invalid description",
          input: { description: 123 },
          message: 'Campo "Descrição" da localização é inválido.',
          action: "Informe um texto válido ou não preencha esse campo.",
        },
        {
          scenario: "with empty description",
          input: { description: "" },
          message: 'Campo "Descrição" da localização é inválido.',
          action: "Informe um texto válido ou não preencha esse campo.",
        },
        {
          scenario: "with description longer than 1000 characters",
          input: { description: "A".repeat(1001) },
          message:
            'Campo "Descrição" da localização não pode ter mais de 1000 caracteres.',
          action: 'Reduza o tamanho do campo "Descrição".',
        },
        {
          scenario: "with invalid is_active",
          input: { is_active: "true" },
          message: "Status da localização é inválido.",
          action: "Informe um valor booleano para o status da localização.",
        },
        {
          scenario: "with invalid parent ID",
          input: { parent_id: "INVALID_PARENT_ID" },
          message: "Identificador da localização pai é inválido.",
          action: "Informe um identificador válido para a localização pai.",
        },
      ])("Create a location $scenario", async ({ input, message, action }) => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["create:locations"],
        });

        const response = await createLocationRequest(
          {
            code: "VALID-LOCATION",
            name: "Valid Location",
            location_type: "room",
            description: "Valid description.",
            is_active: true,
            ...input,
          },
          session.token,
        );

        const responseBody = await response.json();

        expect(response.status).toBe(400);
        expect(responseBody).toEqual({
          name: "ValidationError",
          message,
          action,
          status_code: 400,
        });
      });
    });
  });
});
