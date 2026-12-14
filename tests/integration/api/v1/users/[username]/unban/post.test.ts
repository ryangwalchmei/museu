import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import userModel from "models/user";
import passwordReset from "models/password-reset";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/users/[username]/unban", () => {
  describe("Anonymous user", () => {
    test("Cannot unban users", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/users/target/unban`,
        {
          method: "POST",
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "unban:user".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Cannot unban users", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/users/target/unban`,
        {
          method: "POST",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "unban:user".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Removes the ban, preserves permissions, records audit and requires a new login", async () => {
      const { user: actor, session } =
        await orchestrator.createAuthenticatedUser({
          features: ["unban:user"],
        });
      const target = await orchestrator.createAuthenticatedUser({
        password: "correct-password",
      });
      await userModel.ban(target.user.username, {
        actor_type: "user",
        actor_user_id: actor.id,
        reason: "Banimento",
      });
      const leftoverSession = await orchestrator.createSession(target.user);
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.user.username}/unban`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: "  Revisão do banimento  " }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: target.user.id,
        username: target.user.username,
        features: target.user.features,
        banned_at: null,
        banned_by: null,
        banned_reason: null,
        updated_at: expect.any(String),
      });
      const stored = await userModel.findOneById(target.user.id);
      expect(stored.banned_at).toBeNull();
      expect(stored.features).toEqual(target.user.features);
      const sessions = await database.query({
        text: "SELECT id FROM sessions WHERE user_id=$1",
        values: [target.user.id],
      });
      expect(sessions.rows).toEqual([]);
      const events = await database.query({
        text: "SELECT * FROM audit_events WHERE entity_id=$1 AND reason=$2",
        values: [target.user.id, "Revisão do banimento"],
      });
      expect(events.rows).toHaveLength(1);
      expect(events.rows[0].actor_user_id).toBe(actor.id);
      expect(events.rows[0].before_data.features).toContain("banned");
      expect(events.rows[0].after_data.features).not.toContain("banned");
      const oldSession = await fetch(`${webserver.origin}/api/v1/user`, {
        headers: { Cookie: `session_id=${leftoverSession.token}` },
      });
      const oldBody = await oldSession.json();
      expect(oldSession.status).toBe(401);
      expect(oldBody).toEqual({
        name: "UnauthorizedError",
        message: "Usuário não possui sessão ativa.",
        action: "Verifique se este usuário está logado e tente novamente.",
        status_code: 401,
      });
      const login = await fetch(`${webserver.origin}/api/v1/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: target.user.email,
          password: "correct-password",
        }),
      });
      const loginBody = await login.json();
      expect(login.status).toBe(201);
      expect(loginBody.user_id).toBe(target.user.id);
    });

    test("Ban permission alone does not grant unban permission", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["ban:user"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/users/target/unban`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "unban:user".',
        status_code: 403,
      });
    });

    test("Requires a reason", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["unban:user"],
      });
      const target = await orchestrator.createUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.username}/unban`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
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

    test("Rejects an unknown username", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["unban:user"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/users/${"missing_user"}/unban`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: "Revisão" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message: "O username informado não foi encontrado no sistema.",
        action: "Verifique se o username está digitado corretamente.",
        status_code: 404,
      });
    });

    test("Rejects an invalid username", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["unban:user"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/users/${"invalid-name"}/unban`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: "Revisão" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O username informado é inválido.",
        action: "Informe um username válido para realizar esta operação.",
        status_code: 400,
      });
    });

    test("Rejects a user who is not banned", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["unban:user"],
      });
      const target = await orchestrator.createUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.username}/unban`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: "Revisão" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(409);
      expect(responseBody).toEqual({
        name: "ConflictError",
        message: "Este usuário não está banido.",
        action: "Consulte a situação atual do usuário.",
        status_code: 409,
      });
    });

    test("Concurrent requests unban only once", async () => {
      const { user: actor, session } =
        await orchestrator.createAuthenticatedUser({
          features: ["unban:user"],
        });
      const target = await orchestrator.createUser();
      await userModel.ban(target.username, {
        actor_type: "user",
        actor_user_id: actor.id,
        reason: "Banimento",
      });
      const responses = await Promise.all(
        [1, 2].map(() =>
          fetch(`${webserver.origin}/api/v1/users/${target.username}/unban`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: `session_id=${session.token}`,
            },
            body: JSON.stringify({ reason: "Revisão" }),
          }),
        ),
      );
      const bodies = await Promise.all(
        responses.map((response) => response.json()),
      );
      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 409,
      ]);
      expect(bodies.find((body) => body.status_code === 409)).toEqual({
        name: "ConflictError",
        message: "Este usuário não está banido.",
        action: "Consulte a situação atual do usuário.",
        status_code: 409,
      });
      const events = await database.query({
        text: "SELECT id FROM audit_events WHERE entity_id=$1 AND reason=$2",
        values: [target.id, "Revisão"],
      });
      expect(events.rows).toHaveLength(1);
    });

    test("Does not reactivate reset tokens issued before the ban", async () => {
      const { user: actor } = await orchestrator.createAuthenticatedUser({
        features: ["unban:user"],
      });
      const target = await orchestrator.createAuthenticatedUser();
      await passwordReset.requestReset({ email: target.user.email });
      const mail = await orchestrator.getLastEmail();
      const token = /#token=([a-f0-9]{64})/.exec(mail.text)![1];
      await userModel.ban(target.user.username, {
        actor_type: "user",
        actor_user_id: actor.id,
        reason: "Banimento",
      });
      await userModel.unban(target.user.username, {
        actor_type: "user",
        actor_user_id: actor.id,
        reason: "Revisão",
      });
      await expect(passwordReset.validate(token)).rejects.toThrow(
        "Este link de recuperação é inválido, expirou ou já foi utilizado.",
      );
    });

    test("Rolls back changes when auditing fails", async () => {
      const { user: actor } = await orchestrator.createAuthenticatedUser({
        features: ["unban:user"],
      });
      const target = await orchestrator.createUser();
      await userModel.ban(target.username, {
        actor_type: "user",
        actor_user_id: actor.id,
        reason: "Banimento",
      });
      await expect(
        userModel.unban(target.username, {
          actor_type: "user",
          actor_user_id: actor.id,
          reason: "Revisão",
          request_id: "invalid",
        }),
      ).rejects.toThrow();
      const stored = await userModel.findOneById(target.id);
      expect(stored.features).toContain("banned");
      expect(stored.banned_at).not.toBeNull();
    });
  });
});
