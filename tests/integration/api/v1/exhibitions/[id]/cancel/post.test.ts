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

describe("POST /api/v1/exhibitions/[id]/cancel", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access exhibitions", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/00000000-0000-0000-0000-000000000001/cancel`,
        { method: "POST", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "cancel:exhibitions".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access exhibitions", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/00000000-0000-0000-0000-000000000001/cancel`,
        {
          method: "POST",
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
          'Verifique se seu usuário possui a feature "cancel:exhibitions".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Cancel draft", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: " Mudança de planejamento " }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(record)),
        status: "cancelled",
        cancelled_at: expect.any(String),
        cancelled_by: user.id,
        cancellation_reason: "Mudança de planejamento",
        updated_at: expect.any(String),
      });
    });
    test("Cancel scheduled exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:exhibitions"],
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
        `${webserver.origin}/api/v1/exhibitions/${record.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: " Mudança de planejamento " }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(record)),
        status: "cancelled",
        cancelled_at: expect.any(String),
        cancelled_by: user.id,
        cancellation_reason: "Mudança de planejamento",
        updated_at: expect.any(String),
      });
    });
    test("Reject cancellation without reason", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}/cancel`,
        {
          method: "POST",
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
        message: "Justificativa obrigatória.",
        action: "Informe o motivo da operação.",
        status_code: 400,
      });
    });
    test("Reject cancellation of active exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      await database.query({
        text: "UPDATE exhibitions SET status='active' WHERE id=$1",
        values: [record.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Cancelar" }),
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
    test("Reject cancellation of finished exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      await database.query({
        text: "UPDATE exhibitions SET status='finished' WHERE id=$1",
        values: [record.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Cancelar" }),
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
    test("Reject cancellation of cancelled exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      await exhibition.cancel(record.id, "Cancelada", {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}/cancel`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Cancelar" }),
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
        `${webserver.origin}/api/v1/exhibitions/${record.id}/cancel`,
        {
          method: "POST",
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
          'Verifique se seu usuário possui a feature "cancel:exhibitions".',
        status_code: 403,
      });
    });
    test("Reject nonexistent exhibition", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["cancel:exhibitions"],
      });
      const record = { id: randomUUID() };
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}/cancel`,
        {
          method: "POST",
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
