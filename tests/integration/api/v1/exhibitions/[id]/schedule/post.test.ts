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

describe("POST /api/v1/exhibitions/[id]/schedule", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access exhibitions", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/00000000-0000-0000-0000-000000000001/schedule`,
        { method: "POST", headers: { "Content-Type": "application/json" } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "schedule:exhibitions".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access exhibitions", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/00000000-0000-0000-0000-000000000001/schedule`,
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
          'Verifique se seu usuário possui a feature "schedule:exhibitions".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Schedule draft and record state change in audit", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["schedule:exhibitions"],
      });
      const record = await orchestrator.createExhibition(
        { starts_on: "2027-01-10" },
        user.id,
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}/schedule`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(record)),
        status: "scheduled",
        updated_at: expect.any(String),
      });
      const audit = await database.query({
        text: "SELECT action,before_data->>'status' AS before,after_data->>'status' AS after FROM audit_events WHERE entity_id=$1 AND action='update'",
        values: [record.id],
      });
      expect(audit.rows).toEqual([
        { action: "update", before: "draft", after: "scheduled" },
      ]);
    });
    test("Reject schedule without start date", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["schedule:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}/schedule`,
        {
          method: "POST",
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
        message: "O campo starts_on é inválido.",
        action: "Informe a data de início antes de agendar.",
        status_code: 400,
      });
    });
    test("Reject repeated scheduling", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["schedule:exhibitions"],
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
        `${webserver.origin}/api/v1/exhibitions/${record.id}/schedule`,
        {
          method: "POST",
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
        action: "Somente exposições em rascunho podem ser agendadas.",
        status_code: 400,
      });
    });
    test("Do not grant scheduling through update permission", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}/schedule`,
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
          'Verifique se seu usuário possui a feature "schedule:exhibitions".',
        status_code: 403,
      });
    });
    test("Read permission does not grant this operation", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions"],
      });
      const record = await orchestrator.createExhibition({}, user.id);
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}/schedule`,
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
          'Verifique se seu usuário possui a feature "schedule:exhibitions".',
        status_code: 403,
      });
    });
    test("Reject nonexistent exhibition", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["schedule:exhibitions"],
      });
      const record = { id: randomUUID() };
      const response = await fetch(
        `${webserver.origin}/api/v1/exhibitions/${record.id}/schedule`,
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
    test("Serialize concurrent scheduling and record a single transition", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["schedule:exhibitions"],
      });
      const record = await orchestrator.createExhibition(
        { starts_on: "2027-01-10" },
        user.id,
      );
      const responses = await Promise.all([
        fetch(`${webserver.origin}/api/v1/exhibitions/${record.id}/schedule`, {
          method: "POST",
          headers: { Cookie: `session_id=${session.token}` },
        }),
        fetch(`${webserver.origin}/api/v1/exhibitions/${record.id}/schedule`, {
          method: "POST",
          headers: { Cookie: `session_id=${session.token}` },
        }),
      ]);
      const responseBodies = await Promise.all(
        responses.map((response) => response.json()),
      );
      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 400,
      ]);
      expect(
        responseBodies[
          responses.findIndex((response) => response.status === 200)
        ],
      ).toEqual({
        ...JSON.parse(JSON.stringify(record)),
        status: "scheduled",
        updated_at: expect.any(String),
      });
      expect(
        responseBodies[
          responses.findIndex((response) => response.status === 400)
        ],
      ).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action: "Somente exposições em rascunho podem ser agendadas.",
        status_code: 400,
      });
      const audit = await database.query({
        text: "SELECT count(*)::integer AS count FROM audit_events WHERE entity_id=$1 AND action='update'",
        values: [record.id],
      });
      expect(audit.rows).toEqual([{ count: 1 }]);
    });
  });
});
