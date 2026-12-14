import { createHash } from "node:crypto";
import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  await orchestrator.deleteAllEmails();
});

describe("POST /api/v1/user-invitations", () => {
  describe("Anonymous user", () => {
    test("Cannot send invitations", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/user-invitations`,
        { method: "POST" },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:user".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Cannot send invitations", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/user-invitations`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:user".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Send a single-use invitation without creating an account", async () => {
      const role = await orchestrator.createRole();
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["create:user", "assign:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/user-invitations`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: " INVITED@example.com ",
            role_id: role.id,
            password: "ignored",
            features: ["dev"],
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: responseBody.id,
        email: "invited@example.com",
        role_id: role.id,
        additional_features: [],
        excluded_features: [],
        invited_by: user.id,
        expires_at: responseBody.expires_at,
        last_sent_at: responseBody.last_sent_at,
        accepted_at: null,
        accepted_user_id: null,
        revoked_at: null,
        revoked_by: null,
        created_at: responseBody.created_at,
      });
      const mail = await orchestrator.getLastEmail();
      const token = mail.text.match(/#token=([a-f0-9]{64})/)[1];
      const stored = await database.query({
        text: "SELECT * FROM user_invitations WHERE id = $1",
        values: [responseBody.id],
      });
      expect(stored.rows[0].token_hash).toBe(
        createHash("sha256").update(token).digest("hex"),
      );
      expect(
        new Date(responseBody.expires_at).getTime() -
          new Date(responseBody.created_at).getTime(),
      ).toBeGreaterThanOrEqual(48 * 60 * 60 * 1000);
      const users = await database.query(
        "SELECT id FROM users WHERE email = 'invited@example.com'",
      );
      expect(users.rows).toEqual([]);
      const events = await database.query({
        text: "SELECT * FROM audit_events WHERE entity_id = $1",
        values: [responseBody.id],
      });
      expect(events.rows).toHaveLength(1);
      expect(JSON.stringify(events.rows)).not.toContain(token);
      expect(events.rows[0].after_data).not.toHaveProperty("token_hash");
      expect(events.rows[0].actor_user_id).toBe(user.id);
    });
    test("Creation permission alone does not grant role assignment", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:user"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/user-invitations`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "assign:roles".',
        status_code: 403,
      });
    });
    test("Cannot grant technical permissions", async () => {
      const role = await orchestrator.createRole({ features: ["dev"] });
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:user", "assign:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/user-invitations`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ email: "dev@example.com", role_id: role.id }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Somente desenvolvedores podem gerenciar permissões técnicas.",
        action: "Solicite a alteração a um desenvolvedor autorizado.",
        status_code: 403,
      });
    });
    test("Reject invalid email", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:user", "assign:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/user-invitations`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ email: "invalid" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O e-mail informado é inválido.",
        action: "Informe um e-mail válido para enviar o convite.",
        status_code: 400,
      });
    });
  });
});
