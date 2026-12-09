import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import database from "infra/database";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/exhibitions", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access exhibitions", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:exhibitions".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to access exhibitions", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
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
          'Verifique se seu usuário possui a feature "create:exhibitions".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Create draft with generated code and server-controlled authorship", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: " Memórias do museu ",
          exhibition_type: "permanent",
          code: "FORGED",
          status: "active",
          created_by: randomUUID(),
          deleted_at: new Date(),
          cancelled_by: randomUUID(),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        code: expect.stringMatching(/^EX-\d{6,}$/),
        title: "Memórias do museu",
        exhibition_type: "permanent",
        description: null,
        organizer_agent_id: null,
        curator_agent_id: null,
        location_id: null,
        starts_on: null,
        ends_on: null,
        status: "draft",
        is_public: false,
        internal_notes: null,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        created_by: user.id,
        updated_by: user.id,
        deleted_at: null,
        deleted_by: null,
        cancelled_at: null,
        cancelled_by: null,
        cancellation_reason: null,
      });
      const audit = await database.query({
        text: "SELECT action,actor_user_id,after_data FROM audit_events WHERE entity_id=$1",
        values: [responseBody.id],
      });
      expect(audit.rows).toEqual([
        { action: "create", actor_user_id: user.id, after_data: responseBody },
      ]);
    });
    test("Create exhibition with agents, location, dates and internal notes", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const agent = await orchestrator.createAnAgent();
      const location = await orchestrator.createALocation();
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Memórias do museu",
          exhibition_type: "permanent",
          description: " Texto curatorial ",
          organizer_agent_id: agent.id,
          curator_agent_id: agent.id,
          location_id: location.id,
          starts_on: "2027-01-10",
          ends_on: "2027-02-10",
          is_public: true,
          internal_notes: " Montagem ",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        ...{
          id: expect.any(String),
          code: expect.stringMatching(/^EX-\d{6,}$/),
          title: "Memórias do museu",
          exhibition_type: "permanent",
          description: null,
          organizer_agent_id: null,
          curator_agent_id: null,
          location_id: null,
          starts_on: null,
          ends_on: null,
          status: "draft",
          is_public: false,
          internal_notes: null,
          created_at: expect.any(String),
          updated_at: expect.any(String),
          created_by: user.id,
          updated_by: user.id,
          deleted_at: null,
          deleted_by: null,
          cancelled_at: null,
          cancelled_by: null,
          cancellation_reason: null,
        },
        description: "Texto curatorial",
        organizer_agent_id: agent.id,
        curator_agent_id: agent.id,
        location_id: location.id,
        starts_on: "2027-01-10",
        ends_on: "2027-02-10",
        is_public: true,
        internal_notes: "Montagem",
      });
    });
    test("Reject blank title", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: " ", exhibition_type: "temporary" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo title é inválido.",
        action: "Informe um título entre 1 e 255 caracteres.",
        status_code: 400,
      });
    });
    test("Reject oversized title", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "a".repeat(256),
          exhibition_type: "temporary",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo title é inválido.",
        action: "Informe um título entre 1 e 255 caracteres.",
        status_code: 400,
      });
    });
    test("Reject invalid type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Exposição",
          exhibition_type: "unknown",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo exhibition_type é inválido.",
        action: "Informe permanent, temporary, travelling ou virtual.",
        status_code: 400,
      });
    });
    test("Reject impossible calendar date", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Exposição",
          exhibition_type: "temporary",
          starts_on: "2027-02-30",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo starts_on é inválido.",
        action: "Informe uma data válida no formato YYYY-MM-DD ou null.",
        status_code: 400,
      });
    });
    test("Reject date with time", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Exposição",
          exhibition_type: "temporary",
          starts_on: "2027-01-01T00:00:00Z",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo starts_on é inválido.",
        action: "Informe uma data válida no formato YYYY-MM-DD ou null.",
        status_code: 400,
      });
    });
    test("Reject reversed dates", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Exposição",
          exhibition_type: "temporary",
          starts_on: "2027-02-10",
          ends_on: "2027-01-10",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo ends_on é inválido.",
        action: "A data final não pode ser anterior à data inicial.",
        status_code: 400,
      });
    });
    test("Reject missing organizer", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Exposição",
          exhibition_type: "temporary",
          organizer_agent_id: randomUUID(),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo organizer_agent_id é inválido.",
        action: "Selecione um agente ativo e não excluído.",
        status_code: 400,
      });
    });
    test("Reject missing curator", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Exposição",
          exhibition_type: "temporary",
          curator_agent_id: randomUUID(),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo curator_agent_id é inválido.",
        action: "Selecione um agente ativo e não excluído.",
        status_code: 400,
      });
    });
    test("Reject missing location", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Exposição",
          exhibition_type: "temporary",
          location_id: randomUUID(),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo location_id é inválido.",
        action: "Selecione um local ativo e não excluído.",
        status_code: 400,
      });
    });
    test("Reject string publication flag", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Exposição",
          exhibition_type: "temporary",
          is_public: "true",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo is_public é inválido.",
        action: "Informe true ou false.",
        status_code: 400,
      });
    });
    test("Reject invalid notes", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Exposição",
          exhibition_type: "temporary",
          internal_notes: 42,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo internal_notes é inválido.",
        action: "Informe um texto ou null.",
        status_code: 400,
      });
    });
    test("Read permission does not grant this operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:exhibitions"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:exhibitions".',
        status_code: 403,
      });
    });
    test("Reject inactive organizer", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const agent = await orchestrator.createAnAgent({ is_active: false });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Exposição",
          exhibition_type: "temporary",
          organizer_agent_id: agent.id,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo organizer_agent_id é inválido.",
        action: "Selecione um agente ativo e não excluído.",
        status_code: 400,
      });
    });
    test("Reject deleted curator", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const agent = await orchestrator.createAnAgent();
      await database.query({
        text: "UPDATE agents SET deleted_at=now(),deleted_by=$2 WHERE id=$1",
        values: [agent.id, user.id],
      });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Exposição",
          exhibition_type: "temporary",
          curator_agent_id: agent.id,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo curator_agent_id é inválido.",
        action: "Selecione um agente ativo e não excluído.",
        status_code: 400,
      });
    });
    test("Reject inactive location", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:exhibitions"],
      });
      const agent = await orchestrator.createALocation({ is_active: false });
      const response = await fetch(`${webserver.origin}/api/v1/exhibitions`, {
        method: "POST",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Exposição",
          exhibition_type: "temporary",
          location_id: agent.id,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo location_id é inválido.",
        action: "Selecione um local ativo e não excluído.",
        status_code: 400,
      });
    });
  });
});
