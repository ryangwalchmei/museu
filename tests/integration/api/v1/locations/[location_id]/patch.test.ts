import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import { randomUUID } from "node:crypto";
import orchestrator from "tests/orchestrator";

import webserver from "infra/webserver";
import location from "models/core/location";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

async function patchLocationRequest(
  locationId: string,
  body: Record<string, unknown>,
  sessionToken?: string,
) {
  return fetch(`${webserver.origin}/api/v1/locations/${locationId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(sessionToken && { Cookie: `session_id=${sessionToken}` }),
    },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/v1/locations/:location_id", () => {
  describe("Authorization", () => {
    test("Reject anonymous user", async () => {
      const item = await orchestrator.createALocation();
      const response = await patchLocationRequest(
        `${item.id}`,
        { name: "Updated location" },
        undefined,
      );
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:locations".',
        status_code: 403,
      });
    });
    test("Reject default user", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const item = await orchestrator.createALocation();
      const response = await patchLocationRequest(
        `${item.id}`,
        { name: "Updated location" },
        session.token,
      );
      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "update:locations".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Update all fields and preserve creation data", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:locations"],
      });
      const item = await orchestrator.createALocation();
      const parent = await orchestrator.createALocation();
      const input = {
        parent_id: parent.id,
        code: "  updated-code  ",
        name: "  Updated  ",
        location_type: "shelf",
        description: "  Description  ",
        address: "  Address  ",
        access_notes: "  Notes  ",
        is_active: false,
      };
      const response = await patchLocationRequest(
        `${item.id}`,
        input,
        session.token,
      );
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body).toEqual({
        ...{
          ...item,
          created_at: item.created_at.toISOString(),
          updated_at: item.updated_at.toISOString(),
        },
        ...input,
        code: "UPDATED-CODE",
        name: "Updated",
        description: "Description",
        address: "Address",
        access_notes: "Notes",
        updated_at: expect.any(String),
      });
      expect(body).toEqual(
        JSON.parse(JSON.stringify(await location.findOneById(item.id))),
      );
    });
    test.each([
      { name: "New name" },
      { code: "NEW-CODE" },
      { location_type: "cabinet" },
      { description: "New description" },
      { address: "New address" },
      { access_notes: "New notes" },
      { is_active: false },
    ])("Update only %j", async (input) => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:locations"],
      });
      const item = await orchestrator.createALocation();
      const response = await patchLocationRequest(
        `${item.id}`,
        input,
        session.token,
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        ...{
          ...item,
          created_at: item.created_at.toISOString(),
          updated_at: item.updated_at.toISOString(),
        },
        ...input,
        updated_at: expect.any(String),
      });
    });
    test.each(["description", "address", "access_notes"] as const)(
      "Clear optional %s",
      async (key) => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["update:locations"],
        });
        const item = await orchestrator.createALocation({
          description: "text",
          address: "text",
          access_notes: "text",
        });
        const response = await patchLocationRequest(
          `${item.id}`,
          {
            [key]: null,
          },
          session.token,
        );
        expect(response.status).toBe(200);
        expect(await response.json()).toEqual({
          ...{
            ...item,
            created_at: item.created_at.toISOString(),
            updated_at: item.updated_at.toISOString(),
          },
          [key]: null,
          updated_at: expect.any(String),
        });
      },
    );
    test("Activate an inactive location", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:locations"],
      });
      const item = await orchestrator.createALocation({ is_active: false });
      const response = await patchLocationRequest(
        `${item.id}`,
        {
          is_active: true,
        },
        session.token,
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ is_active: true });
    });
    test("Preserve own code", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:locations"],
      });
      const item = await orchestrator.createALocation();
      const response = await patchLocationRequest(
        `${item.id}`,
        {
          code: item.code.toLowerCase(),
        },
        session.token,
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ code: item.code });
    });
    test.each([false, true])(
      "Reject duplicate code (deleted=%s)",
      async (deleted) => {
        const { user, session } = await orchestrator.createAuthenticatedUser({
          features: ["update:locations"],
        });
        const item = await orchestrator.createALocation();
        const other = await orchestrator.createALocation();
        if (deleted)
          await location.softDelete(other.id, user.id, {
            actor_type: "system",
            reason: "Exclusão de teste",
          });
        const response = await patchLocationRequest(
          `${item.id}`,
          {
            code: other.code,
          },
          session.token,
        );
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({
          name: "ValidationError",
          message: "O código informado já está em uso.",
          action: "Insira um código diferente para a localização.",
          status_code: 400,
        });
        expect(await location.findOneById(item.id)).toEqual(item);
      },
    );
    test("Reject invalid UUID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:locations"],
      });
      const response = await patchLocationRequest(
        "INVALID",
        { name: "New" },
        session.token,
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        name: "ValidationError",
        message: "Identificador da localização é inválido.",
        action: "Informe um identificador válido para a localização.",
        status_code: 400,
      });
    });
    test("Reject missing location", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:locations"],
      });
      const response = await patchLocationRequest(
        `${randomUUID()}`,
        {
          name: "New",
        },
        session.token,
      );
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        name: "NotFoundError",
        message: "Localização não encontrada.",
        action: "Verifique se o identificador da localização está correto.",
        status_code: 404,
      });
    });
    test("Reject deleted location", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["update:locations"],
      });
      const item = await orchestrator.createALocation();
      await location.softDelete(item.id, user.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      });
      const response = await patchLocationRequest(
        `${item.id}`,
        { name: "New" },
        session.token,
      );
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        name: "NotFoundError",
        message: "Localização não encontrada.",
        action: "Verifique se o identificador da localização está correto.",
        status_code: 404,
      });
    });
    test("Update timestamp and ignore protected fields", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["update:locations"],
      });
      const item = await orchestrator.createALocation();
      const previous = await database.query({
        text: "UPDATE locations SET updated_at = now() - interval '1 day' WHERE id = $1 RETURNING updated_at;",
        values: [item.id],
      });
      const response = await patchLocationRequest(
        `${item.id}`,
        {
          name: "New",
          id: randomUUID(),
          created_at: "2000-01-01",
          updated_at: "2000-01-01",
          deleted_at: "2000-01-01",
          deleted_by: user.id,
        },
        session.token,
      );
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body).toEqual({
        ...{
          ...item,
          created_at: item.created_at.toISOString(),
          updated_at: item.updated_at.toISOString(),
        },
        name: "New",
        updated_at: expect.any(String),
      });
      expect(new Date(body.updated_at).getTime()).toBeGreaterThan(
        new Date(previous.rows[0].updated_at).getTime(),
      );
      expect(body).toEqual(
        JSON.parse(JSON.stringify(await location.findOneById(item.id))),
      );
    });
    test.each([{}, { id: "protected" }])(
      "Reject empty or protected-only input %j",
      async (input) => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["update:locations"],
        });
        const item = await orchestrator.createALocation();
        const response = await patchLocationRequest(
          `${item.id}`,
          input,
          session.token,
        );
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({
          name: "ValidationError",
          message: "Nenhum dado foi enviado para atualização.",
          action: "Preencha os campos requeridos e tente novamente.",
          status_code: 400,
        });
      },
    );
    test.each([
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
    ])("Reject $scenario", async ({ input, message, action }) => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:locations"],
      });
      const item = await orchestrator.createALocation();
      const response = await patchLocationRequest(
        `${item.id}`,
        input,
        session.token,
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        name: "ValidationError",
        message: message,
        action: action,
        status_code: 400,
      });
      expect(await location.findOneById(item.id)).toEqual(item);
    });
    test("Move root to parent, transfer to another parent and detach", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:locations"],
      });
      const item = await orchestrator.createALocation();
      const parent1 = await orchestrator.createALocation();
      const parent2 = await orchestrator.createALocation();
      for (const parent_id of [parent1.id, parent2.id, null]) {
        const response = await patchLocationRequest(
          `${item.id}`,
          {
            parent_id,
          },
          session.token,
        );
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ parent_id });
        expect((await location.findOneById(item.id))?.parent_id).toBe(
          parent_id,
        );
      }
    });
    test.each(["missing", "inactive", "deleted"])(
      "Reject %s parent",
      async (state) => {
        const { user, session } = await orchestrator.createAuthenticatedUser({
          features: ["update:locations"],
        });
        const item = await orchestrator.createALocation();
        const parent =
          state === "missing"
            ? undefined
            : await orchestrator.createALocation({
                is_active: state !== "inactive",
              });
        if (state === "deleted" && parent)
          await location.softDelete(parent.id, user.id, {
            actor_type: "system",
            reason: "Exclusão de teste",
          });
        const response = await patchLocationRequest(
          `${item.id}`,
          {
            parent_id: parent?.id ?? randomUUID(),
          },
          session.token,
        );
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({
          name: "ValidationError",
          message:
            state === "inactive"
              ? "A localização pai está inativa."
              : "Localização pai não encontrada.",
          action:
            state === "inactive"
              ? "Selecione uma localização pai ativa."
              : "Selecione uma localização pai existente.",
          status_code: 400,
        });
      },
    );
    test("Reject self-reference", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:locations"],
      });
      const item = await orchestrator.createALocation();
      const response = await patchLocationRequest(
        `${item.id}`,
        {
          parent_id: item.id.toUpperCase(),
        },
        session.token,
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        name: "ValidationError",
        message: "Uma localização não pode ser sua própria localização pai.",
        action: "Selecione outra localização pai.",
        status_code: 400,
      });
    });
    test.each([1, 2])(
      "Reject circular hierarchy at depth %s",
      async (depth) => {
        const { session } = await orchestrator.createAuthenticatedUser({
          features: ["update:locations"],
        });
        const root = await orchestrator.createALocation();
        let child = root;
        for (let i = 0; i < depth; i++)
          child = await orchestrator.createALocation({ parent_id: child.id });
        const response = await patchLocationRequest(
          `${root.id}`,
          {
            parent_id: child.id,
          },
          session.token,
        );
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({
          name: "ValidationError",
          message: "Referência hierárquica circular detectada.",
          action:
            "Selecione uma localização pai que não seja descendente da localização atual.",
          status_code: 400,
        });
        expect(await location.findOneById(root.id)).toEqual(root);
      },
    );
  });
});
