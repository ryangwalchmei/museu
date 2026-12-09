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

describe("POST /api/v1/users/[username]/ban", () => {
  describe("Anonymous user", () => {
    test("Cannot ban users", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/users/target/ban`,
        {
          method: "POST",
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "ban:user".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Cannot ban users", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/users/target/ban`,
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
        action: 'Verifique se seu usuário possui a feature "ban:user".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Bans the user, revokes every session and records the responsible user and reason", async () => {
      const { user: actor, session } =
        await orchestrator.createAuthenticatedUser({ features: ["ban:user"] });
      const target = await orchestrator.createAuthenticatedUser({
        password: "correct-password",
      });
      await orchestrator.createSession(target.user);
      const unaffected = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.user.username}/ban`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: "  Uso indevido da conta.  " }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: target.user.id,
        username: target.user.username,
        features: [...target.user.features, "banned"],
        banned_at: expect.any(String),
        banned_by: actor.id,
        banned_reason: "Uso indevido da conta.",
        updated_at: expect.any(String),
      });
      expect(new Date(responseBody.banned_at).toISOString()).toBe(
        responseBody.banned_at,
      );
      const stored = await userModel.findOneById(target.user.id);
      expect(stored.banned_at!.toISOString()).toBe(responseBody.banned_at);
      const sessions = await database.query({
        text: "SELECT id FROM sessions WHERE user_id = $1",
        values: [target.user.id],
      });
      expect(sessions.rows).toEqual([]);
      const events = await database.query({
        text: "SELECT * FROM audit_events WHERE entity_id = $1 AND after_data->'features' ? 'banned'",
        values: [target.user.id],
      });
      expect(events.rows).toHaveLength(1);
      expect(events.rows[0].actor_user_id).toBe(actor.id);
      expect(events.rows[0].reason).toBe("Uso indevido da conta.");
      expect(events.rows[0].after_data.banned_by).toBe(actor.id);
      expect(events.rows[0].after_data).not.toHaveProperty("password");
      const oldSession = await fetch(`${webserver.origin}/api/v1/user`, {
        headers: { Cookie: `session_id=${target.session.token}` },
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
      expect(login.status).toBe(401);
      expect(loginBody).toEqual({
        name: "UnauthorizedError",
        message: "Dados de autenticação não conferem.",
        action: "Verifique se os dados enviados estão corretos.",
        status_code: 401,
      });
      const otherResponse = await fetch(`${webserver.origin}/api/v1/user`, {
        headers: { Cookie: `session_id=${unaffected.session.token}` },
      });
      expect(otherResponse.status).toBe(200);
    });
    test("Requires a reason", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["ban:user"],
      });
      const target = await orchestrator.createUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.username}/ban`,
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
        features: ["ban:user"],
      });

      const response = await fetch(
        `${webserver.origin}/api/v1/users/${"missing_user"}/ban`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: "Teste" }),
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
    test("Rejects self banning", async () => {
      const { user: actor, session } =
        await orchestrator.createAuthenticatedUser({ features: ["ban:user"] });

      const response = await fetch(
        `${webserver.origin}/api/v1/users/${actor.username}/ban`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: "Teste" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Não é permitido banir este usuário.",
        action: "Escolha outra conta que não possua a feature dev.",
        status_code: 403,
      });
    });
    test("Rejects banning developers", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["ban:user"],
      });
      const target = await orchestrator.createAuthenticatedUser({
        features: ["dev"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.user.username}/ban`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: "Teste" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Não é permitido banir este usuário.",
        action: "Escolha outra conta que não possua a feature dev.",
        status_code: 403,
      });
    });
    test("Rejects repeated banning", async () => {
      const { user: actor, session } =
        await orchestrator.createAuthenticatedUser({ features: ["ban:user"] });
      const target = await orchestrator.createUser();
      await userModel.ban(target.username, {
        actor_type: "user",
        actor_user_id: actor.id,
        reason: "Primeiro banimento",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.username}/ban`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: "Teste" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(409);
      expect(responseBody).toEqual({
        name: "ConflictError",
        message: "Este usuário já está banido.",
        action: "Consulte a situação atual do usuário.",
        status_code: 409,
      });
    });
    test("Concurrent bans produce one mutation and one conflict", async () => {
      const { user: actor, session } =
        await orchestrator.createAuthenticatedUser({ features: ["ban:user"] });
      const target = await orchestrator.createUser();
      const responses = await Promise.all(
        [1, 2].map(() =>
          fetch(`${webserver.origin}/api/v1/users/${target.username}/ban`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Cookie: `session_id=${session.token}`,
            },
            body: JSON.stringify({ reason: "Concorrência" }),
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
        message: "Este usuário já está banido.",
        action: "Consulte a situação atual do usuário.",
        status_code: 409,
      });
      const stored = await userModel.findOneById(target.id);
      expect(
        stored.features.filter((feature) => feature === "banned"),
      ).toHaveLength(1);
      expect(stored.banned_by).toBe(actor.id);
    });

    test("Rolls back the ban and session deletion when audit recording fails", async () => {
      const { user: actor } = await orchestrator.createAuthenticatedUser({
        features: ["ban:user"],
      });
      const target = await orchestrator.createAuthenticatedUser();
      await expect(
        userModel.ban(target.user.username, {
          actor_type: "user",
          actor_user_id: actor.id,
          reason: "Teste de rollback",
          request_id: "invalid",
        }),
      ).rejects.toThrow();
      const stored = await userModel.findOneById(target.user.id);
      expect(stored.banned_at).toBeNull();
      expect(stored.features).not.toContain("banned");
      const response = await fetch(`${webserver.origin}/api/v1/user`, {
        headers: { Cookie: `session_id=${target.session.token}` },
      });
      expect(response.status).toBe(200);
    });

    test("A banned administrator cannot ban other users", async () => {
      const { user: actor, session } =
        await orchestrator.createAuthenticatedUser({
          features: ["ban:user", "banned"],
        });
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${actor.username}/ban`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: "Teste" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(401);
      expect(responseBody).toEqual({
        name: "UnauthorizedError",
        message: "Usuário não possui sessão ativa.",
        action: "Verifique se este usuário está logado e tente novamente.",
        status_code: 401,
      });
    });
    test("Blocks login and existing sessions with only the banned feature", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["read:user"],
        password: "correct-password",
      });
      await database.query({
        text: "UPDATE users SET features = array_append(features, 'banned') WHERE id = $1",
        values: [user.id],
      });
      const response = await fetch(`${webserver.origin}/api/v1/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: user.email,
          password: "correct-password",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(401);
      expect(responseBody).toEqual({
        name: "UnauthorizedError",
        message: "Dados de autenticação não conferem.",
        action: "Verifique se os dados enviados estão corretos.",
        status_code: 401,
      });
      const oldSession = await fetch(`${webserver.origin}/api/v1/user`, {
        headers: { Cookie: `session_id=${session.token}` },
      });
      const oldBody = await oldSession.json();
      expect(oldSession.status).toBe(401);
      expect(oldBody).toEqual({
        name: "UnauthorizedError",
        message: "Usuário não possui sessão ativa.",
        action: "Verifique se este usuário está logado e tente novamente.",
        status_code: 401,
      });
      await passwordReset.requestReset({ email: user.email });
      const tokens = await database.query({
        text: "SELECT id FROM password_reset_tokens WHERE user_id = $1",
        values: [user.id],
      });
      expect(tokens.rows).toEqual([]);
    });
    test("Blocks login and existing sessions with only banned_at", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["read:user"],
        password: "correct-password",
      });
      await database.query({
        text: "UPDATE users SET banned_at = now() WHERE id = $1",
        values: [user.id],
      });
      const response = await fetch(`${webserver.origin}/api/v1/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: user.email,
          password: "correct-password",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(401);
      expect(responseBody).toEqual({
        name: "UnauthorizedError",
        message: "Dados de autenticação não conferem.",
        action: "Verifique se os dados enviados estão corretos.",
        status_code: 401,
      });
      const oldSession = await fetch(`${webserver.origin}/api/v1/user`, {
        headers: { Cookie: `session_id=${session.token}` },
      });
      const oldBody = await oldSession.json();
      expect(oldSession.status).toBe(401);
      expect(oldBody).toEqual({
        name: "UnauthorizedError",
        message: "Usuário não possui sessão ativa.",
        action: "Verifique se este usuário está logado e tente novamente.",
        status_code: 401,
      });
      await passwordReset.requestReset({ email: user.email });
      const tokens = await database.query({
        text: "SELECT id FROM password_reset_tokens WHERE user_id = $1",
        values: [user.id],
      });
      expect(tokens.rows).toEqual([]);
    });
    test("Rejects a password reset link issued before the ban", async () => {
      const { user: actor, session } =
        await orchestrator.createAuthenticatedUser({ features: ["ban:user"] });
      const target = await orchestrator.createAuthenticatedUser();
      await passwordReset.requestReset({ email: target.user.email });
      const mail = await orchestrator.getLastEmail();
      const token = /#token=([a-f0-9]{64})/.exec(mail.text)![1];
      await userModel.ban(target.user.username, {
        actor_type: "user",
        actor_user_id: actor.id,
        reason: "Abuso",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/password-resets`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            password: "new-password",
            password_confirmation: "new-password",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(404);
      expect(responseBody).toEqual({
        name: "NotFoundError",
        message:
          "Este link de recuperação é inválido, expirou ou já foi utilizado.",
        action: "Solicite um novo link de recuperação de senha.",
        status_code: 404,
      });
      const validation = await fetch(
        `${webserver.origin}/api/v1/password-resets/validate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        },
      );
      expect(validation.status).toBe(404);
      const repeatedBan = await fetch(
        `${webserver.origin}/api/v1/users/${target.user.username}/ban`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ reason: "Repetido" }),
        },
      );
      expect(repeatedBan.status).toBe(409);
    });

    test("Does not allow the generic user update to remove a ban", async () => {
      const { user: actor, session } =
        await orchestrator.createAuthenticatedUser({
          features: ["dev", "update:user", "update:user:others"],
        });
      const target = await orchestrator.createAuthenticatedUser();
      await userModel.ban(target.user.username, {
        actor_type: "user",
        actor_user_id: actor.id,
        reason: "Abuso",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.user.username}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ features: target.user.features }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O banimento não pode ser alterado pela edição de features.",
        action: "Utilize a operação específica de banimento de usuários.",
        status_code: 400,
      });
      const stored = await userModel.findOneById(target.user.id);
      expect(stored.features).toContain("banned");
      expect(stored.banned_at).not.toBeNull();
    });
  });
});
