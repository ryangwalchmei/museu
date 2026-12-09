import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import database from "infra/database";
import webserver from "infra/webserver";
import exhibition from "models/core/exhibition";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("PATCH /api/v1/exhibitions/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access exhibitions", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/00000000-0000-0000-0000-000000000001`,
        { method: "PATCH", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:exhibitions".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access exhibitions", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/00000000-0000-0000-0000-000000000001`,
        {
          method: "PATCH",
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
          'Verifique se seu usuário possui a feature "update:exhibitions".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Edit draft while ignoring code, status and audit fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            title: " Revisada ",
            starts_on: "2027-01-10",
            code: "FAKE",
            status: "active",
            created_by: randomUUID(),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(record)),
        title: "Revisada",
        starts_on: "2027-01-10",
        updated_at: expect.any(String),
      });
    });
    test("Edit scheduled exhibition and clear optional fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:exhibitions"],
      });
      const record = await orchestrator.createExhibition(
        {
          starts_on: "2027-01-10",
          is_public: true,
          internal_notes: "Restrito",
        },
        user.id,
      );
      await exhibition.schedule(record.id, {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            description: null,
            internal_notes: null,
            is_public: false,
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(record)),
        status: "scheduled",
        internal_notes: null,
        is_public: false,
        updated_at: expect.any(String),
      });
    });
    test("Reject removing scheduled start date", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:exhibitions"],
      });
      const record = await orchestrator.createExhibition(
        {
          starts_on: "2027-01-10",
          is_public: true,
          internal_notes: "Restrito",
        },
        user.id,
      );
      await exhibition.schedule(record.id, {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ starts_on: null }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo starts_on é inválido.",
        action: "Uma exposição agendada precisa de data de início.",
        status_code: 400,
      });
    });
    test("Validate date interval against unchanged fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:exhibitions"],
      });
      const record = await orchestrator.createExhibition(
        {
          starts_on: "2027-01-10",
          is_public: true,
          internal_notes: "Restrito",
        },
        user.id,
      );
      await exhibition.schedule(record.id, {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ ends_on: "2027-01-01" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo ends_on é inválido.",
        action: "A data final não pode ser anterior à data inicial.",
        status_code: 400,
      });
    });
    test("Reject empty update", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nenhum dado foi enviado para atualização.",
        action: "Preencha os campos requeridos e tente novamente.",
        status_code: 400,
      });
    });
    test("Reject editing active exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      await database.query({
        text: "UPDATE exhibitions SET status='active' WHERE id=$1",
        values: [record.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Revisada" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action: "Esta operação exige uma exposição em rascunho ou agendada.",
        status_code: 400,
      });
    });
    test("Reject editing finished exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      await database.query({
        text: "UPDATE exhibitions SET status='finished' WHERE id=$1",
        values: [record.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Revisada" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action: "Esta operação exige uma exposição em rascunho ou agendada.",
        status_code: 400,
      });
    });
    test("Reject editing cancelled exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      await exhibition.cancel(record.id, "Cancelada", {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Revisada" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action: "Esta operação exige uma exposição em rascunho ou agendada.",
        status_code: 400,
      });
    });
    test("Read permission does not grant this operation", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({}),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "update:exhibitions".',
        status_code: 403,
      });
    });
    test("Reject nonexistent exhibition", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["update:exhibitions"],
      });
      const record = { id: randomUUID() };
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ title: "Revisada", reason: "Correção" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "Exposição não encontrada.",
        action: "Verifique se o identificador da exposição está correto.",
        status_code: 404,
      });
    });
  });
});
