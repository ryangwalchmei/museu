import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import exhibition from "models/core/exhibition";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/exhibitions/[id]", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access exhibitions", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/00000000-0000-0000-0000-000000000001`,
        { method: "GET", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "read:exhibitions:public".',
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
          'Verifique se seu usuário possui a feature "read:exhibitions:public".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Read complete internal exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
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
      expect(responseBody).toEqual(JSON.parse(JSON.stringify(record)));
    });
    test("Read public scheduled exhibition without internal fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions:public"],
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
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: record.id,
        code: record.code,
        title: record.title,
        description: null,
        exhibition_type: "temporary",
        starts_on: "2027-01-10",
        ends_on: null,
        status: "scheduled",
      });
    });
    test("Hide draft even when marked public", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions:public"],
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
      await database.query({
        text: "UPDATE exhibitions SET status='draft' WHERE id=$1",
        values: [record.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "GET",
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
        message: "Exposição não encontrada.",
        action: "Verifique se o identificador da exposição está correto.",
        status_code: 404,
      });
    });
    test("Hide private exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions:public"],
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
      await database.query({
        text: "UPDATE exhibitions SET is_public=false WHERE id=$1",
        values: [record.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "GET",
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
        message: "Exposição não encontrada.",
        action: "Verifique se o identificador da exposição está correto.",
        status_code: 404,
      });
    });
    test("Hide cancelled exhibition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions:public"],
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
      await exhibition.cancel(record.id, "Cancelada", {
        actor_type: "user",
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "GET",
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
        message: "Exposição não encontrada.",
        action: "Verifique se o identificador da exposição está correto.",
        status_code: 404,
      });
    });
    test("Hide deleted draft", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions:public"],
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
      await database.query({
        text: "UPDATE exhibitions SET status='draft',deleted_at=now(),deleted_by=$2 WHERE id=$1",
        values: [record.id, user.id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}`,
        {
          method: "GET",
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
        message: "Exposição não encontrada.",
        action: "Verifique se o identificador da exposição está correto.",
        status_code: 404,
      });
    });
    test("Reject invalid ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/invalid`,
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
        message: "O campo id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });
  });
});
