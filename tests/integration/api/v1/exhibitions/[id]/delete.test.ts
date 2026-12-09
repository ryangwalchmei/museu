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

describe("DELETE /api/v1/exhibitions/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access exhibitions", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/00000000-0000-0000-0000-000000000001`,
        { method: "DELETE", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "delete:exhibitions".',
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
          method: "DELETE",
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
          'Verifique se seu usuário possui a feature "delete:exhibitions".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Soft delete draft with justification and preserve generated code", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Cadastro duplicado" }),
        },
      );
      expect(response.status).toBe(204);
      expect(await response.text()).toBe("");
      const result = await database.query({
        text: "SELECT code,deleted_by,deleted_at FROM exhibitions WHERE id=$1",
        values: [record.id],
      });
      expect(result.rows).toEqual([
        {
          code: record.code,
          deleted_by: user.id,
          deleted_at: expect.any(Date),
        },
      ]);
      const audit = await database.query({
        text: "SELECT action,reason,actor_user_id FROM audit_events WHERE entity_id=$1 AND action='soft_delete'",
        values: [record.id],
      });
      expect(audit.rows).toEqual([
        {
          action: "soft_delete",
          reason: "Cadastro duplicado",
          actor_user_id: user.id,
        },
      ]);
    });
    test("Reject missing deletion reason", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "DELETE",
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
    test("Reject repeated deletion with JSON response", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      await exhibition.softDelete(record.id, "Duplicado", {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Remover" }),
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
    test("Reject deleting scheduled exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      await database.query({
        text: "UPDATE exhibitions SET status='scheduled',starts_on='2027-01-10' WHERE id=$1",
        values: [record.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Remover" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action: "Somente exposições em rascunho podem ser excluídas.",
        status_code: 400,
      });
    });
    test("Reject deleting active exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      await database.query({
        text: "UPDATE exhibitions SET status='active',starts_on='2027-01-10' WHERE id=$1",
        values: [record.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Remover" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action: "Somente exposições em rascunho podem ser excluídas.",
        status_code: 400,
      });
    });
    test("Reject deleting finished exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      await database.query({
        text: "UPDATE exhibitions SET status='finished',starts_on='2027-01-10' WHERE id=$1",
        values: [record.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Remover" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action: "Somente exposições em rascunho podem ser excluídas.",
        status_code: 400,
      });
    });
    test("Reject deleting cancelled exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      await exhibition.cancel(record.id, "Cancelada", {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "DELETE",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: "Remover" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action: "Somente exposições em rascunho podem ser excluídas.",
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
          method: "DELETE",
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
          'Verifique se seu usuário possui a feature "delete:exhibitions".',
        status_code: 403,
      });
    });
    test("Reject nonexistent exhibition", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:exhibitions"],
      });
      const record = { id: randomUUID() };
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "DELETE",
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
