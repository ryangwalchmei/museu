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

describe("GET /api/v1/exhibitions", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access exhibitions", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });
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
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "GET",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
      });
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
        `${webserver.origin}/api/v1/exhibitions?search=${record.code}&limit=1&offset=0`,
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
      expect(responseBody).toEqual([JSON.parse(JSON.stringify(record))]);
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
        `${webserver.origin}/api/v1/exhibitions?search=${record.code}`,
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
      expect(responseBody).toEqual([
        {
          id: record.id,
          code: record.code,
          title: record.title,
          description: null,
          exhibition_type: "temporary",
          starts_on: "2027-01-10",
          ends_on: null,
          status: "scheduled",
        },
      ]);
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
        `${webserver.origin}/api/v1/exhibitions?search=${record.code}`,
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
      expect(responseBody).toEqual([]);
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
        `${webserver.origin}/api/v1/exhibitions?search=${record.code}`,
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
      expect(responseBody).toEqual([]);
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
        `${webserver.origin}/api/v1/exhibitions?search=${record.code}`,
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
      expect(responseBody).toEqual([]);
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
        `${webserver.origin}/api/v1/exhibitions?search=${record.code}`,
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
      expect(responseBody).toEqual([]);
    });
    test("Reject invalid status filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions?status=unknown`,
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
        message: "O campo status é inválido.",
        action: "Informe draft, scheduled, active, finished ou cancelled.",
        status_code: 400,
      });
    });
    test("Reject invalid exhibition_type filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions?exhibition_type=unknown`,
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
        message: "O campo exhibition_type é inválido.",
        action: "Informe permanent, temporary, travelling ou virtual.",
        status_code: 400,
      });
    });
    test("Reject invalid limit filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions?limit=101`,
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
        message: "O campo limit é inválido.",
        action: "Informe um inteiro entre 1 e 100.",
        status_code: 400,
      });
    });
    test("Reject invalid offset filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions?offset=-1`,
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
        message: "O campo offset é inválido.",
        action: "Informe um inteiro entre 0 e 2147483647.",
        status_code: 400,
      });
    });
    test("Reject invalid search filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions?search=a&search=b`,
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
        message: "O campo search é inválido.",
        action: "Informe um texto de até 100 caracteres.",
        status_code: 400,
      });
    });
  });
});
