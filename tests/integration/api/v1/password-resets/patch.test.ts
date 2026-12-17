import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import passwordReset from "models/password-reset";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  await orchestrator.deleteAllEmails();
});

describe("PATCH /api/v1/password-resets", () => {
  describe("Anonymous user", () => {
    test("Reset password, invalidate existing sessions and log in with the new password", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        password: "old-password",
      });
      await passwordReset.requestReset({ email: user.email });
      const mail = await orchestrator.getLastEmail();
      const token = /#token=([a-f0-9]{64})/.exec(mail.text)![1];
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
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        message: "Senha redefinida com sucesso. Entre com sua nova senha.",
        notice_sent: true,
      });
      expect(response.headers.get("set-cookie")).toContain(
        "session_id=invalid",
      );
      const sessions = await database.query({
        text: "SELECT * FROM sessions WHERE user_id=$1",
        values: [user.id],
      });
      expect(sessions.rows).toEqual([]);
      const oldSessionResponse = await fetch(
        `${webserver.origin}/api/v1/user`,
        { headers: { Cookie: `session_id=${session.token}` } },
      );
      expect(oldSessionResponse.status).toBe(401);
      const oldLogin = await fetch(`${webserver.origin}/api/v1/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, password: "old-password" }),
      });
      const oldBody = await oldLogin.json();
      expect(oldLogin.status).toBe(401);
      expect(oldBody).toEqual({
        name: "UnauthorizedError",
        message: "Dados de autenticação não conferem.",
        action: "Verifique se os dados enviados estão corretos.",
        status_code: 401,
      });
      const newLogin = await fetch(`${webserver.origin}/api/v1/sessions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: user.email, password: "new-password" }),
      });
      const newBody = await newLogin.json();
      expect(newLogin.status).toBe(201);
      expect(newBody.user_id).toBe(user.id);
      const storedSession = await database.query({
        text: "SELECT * FROM sessions WHERE token=$1",
        values: [newBody.token],
      });
      expect(JSON.parse(JSON.stringify(storedSession.rows[0]))).toMatchObject(
        newBody,
      );
    });
    test("Reject concurrent reuse of a token", async () => {
      const { user } = await orchestrator.createAuthenticatedUser({
        password: "old-password",
      });
      await passwordReset.requestReset({ email: user.email });
      const mail = await orchestrator.getLastEmail();
      const token = /#token=([a-f0-9]{64})/.exec(mail.text)![1];
      const responses = await Promise.all(
        [1, 2].map(() =>
          fetch(`${webserver.origin}/api/v1/password-resets`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              token,
              password: "concurrent-password",
              password_confirmation: "concurrent-password",
            }),
          }),
        ),
      );
      const bodies = await Promise.all(
        responses.map((response) => response.json()),
      );
      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 404,
      ]);
      expect(
        bodies[responses.findIndex((response) => response.status === 404)],
      ).toEqual({
        name: "NotFoundError",
        message:
          "Este link de recuperação é inválido, expirou ou já foi utilizado.",
        action: "Solicite um novo link de recuperação de senha.",
        status_code: 404,
      });
    });
    test("Reject an expired link", async () => {
      const { user } = await orchestrator.createAuthenticatedUser({
        password: "old-password",
      });
      await passwordReset.requestReset({ email: user.email });
      const mail = await orchestrator.getLastEmail();
      const token = /#token=([a-f0-9]{64})/.exec(mail.text)![1];
      await database.query({
        text: "UPDATE password_reset_tokens SET expires_at=now()-interval '1 second' WHERE user_id=$1",
        values: [user.id],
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
    });
    test("Reject a used link", async () => {
      const { user } = await orchestrator.createAuthenticatedUser({
        password: "old-password",
      });
      await passwordReset.requestReset({ email: user.email });
      const mail = await orchestrator.getLastEmail();
      const token = /#token=([a-f0-9]{64})/.exec(mail.text)![1];
      await passwordReset.reset({
        token,
        password: "first-password",
        password_confirmation: "first-password",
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
    });
    test("Reject a link after the account is deactivated", async () => {
      const { user } = await orchestrator.createAuthenticatedUser({
        password: "old-password",
      });
      await passwordReset.requestReset({ email: user.email });
      const mail = await orchestrator.getLastEmail();
      const token = /#token=([a-f0-9]{64})/.exec(mail.text)![1];
      await database.query({
        text: "UPDATE users SET deactivated_at=now() WHERE id=$1",
        values: [user.id],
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
    });
    test("Reject a link issued before another password change", async () => {
      const { user } = await orchestrator.createAuthenticatedUser({
        password: "old-password",
      });
      await passwordReset.requestReset({ email: user.email });
      const mail = await orchestrator.getLastEmail();
      const token = /#token=([a-f0-9]{64})/.exec(mail.text)![1];
      await database.query({
        text: "UPDATE users SET password_changed_at=clock_timestamp() WHERE id=$1",
        values: [user.id],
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
    });
    test("Reject mismatched confirmation without consuming the token", async () => {
      const { user } = await orchestrator.createAuthenticatedUser({
        password: "old-password",
      });
      await passwordReset.requestReset({ email: user.email });
      const mail = await orchestrator.getLastEmail();
      const token = /#token=([a-f0-9]{64})/.exec(mail.text)![1];
      const response = await fetch(
        `${webserver.origin}/api/v1/password-resets`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            password: "new-password",
            password_confirmation: "different",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "As senhas não coincidem.",
        action: "Digite a mesma senha nos dois campos.",
        status_code: 400,
      });
      expect(await passwordReset.validate(token)).toEqual({ valid: true });
    });
    test("Reject a password exceeding bcrypt's byte limit without consuming the token", async () => {
      const { user } = await orchestrator.createAuthenticatedUser({
        password: "old-password",
      });
      await passwordReset.requestReset({ email: user.email });
      const mail = await orchestrator.getLastEmail();
      const token = /#token=([a-f0-9]{64})/.exec(mail.text)![1];
      const response = await fetch(
        `${webserver.origin}/api/v1/password-resets`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            password: "á".repeat(37),
            password_confirmation: "á".repeat(37),
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "A nova senha é inválida.",
        action: "Informe uma senha mais curta, sem deixá-la vazia.",
        status_code: 400,
      });
      expect(await passwordReset.validate(token)).toEqual({ valid: true });
    });
    test("Reject malformed tokens", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/password-resets`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: "not-a-token",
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
    });
    test("Reject an empty password without consuming the token", async () => {
      const { user } = await orchestrator.createAuthenticatedUser();
      await passwordReset.requestReset({ email: user.email });
      const mail = await orchestrator.getLastEmail();
      const token = /#token=([a-f0-9]{64})/.exec(mail.text)![1];
      const response = await fetch(
        `${webserver.origin}/api/v1/password-resets`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            password: "",
            password_confirmation: "",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "A nova senha é inválida.",
        action: "Informe uma senha mais curta, sem deixá-la vazia.",
        status_code: 400,
      });
      expect(await passwordReset.validate(token)).toEqual({ valid: true });
    });

    test("Consume all account tokens and revoke all its sessions without affecting other accounts", async () => {
      const { user } = await orchestrator.createAuthenticatedUser();
      const other = await orchestrator.createAuthenticatedUser();
      await orchestrator.createSession(user);
      await passwordReset.requestReset({ email: user.email });
      await database.query({
        text: "UPDATE account_security_attempts SET created_at=created_at-interval '2 minutes' WHERE user_id=$1 AND action='password_reset'",
        values: [user.id],
      });
      await passwordReset.requestReset({ email: user.email });
      const mail = await orchestrator.getLastEmail();
      const token = /#token=([a-f0-9]{64})/.exec(mail.text)![1];
      const response = await fetch(
        `${webserver.origin}/api/v1/password-resets`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            password: "all-sessions",
            password_confirmation: "all-sessions",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        message: "Senha redefinida com sucesso. Entre com sua nova senha.",
        notice_sent: true,
      });
      const tokens = await database.query({
        text: "SELECT used_at FROM password_reset_tokens WHERE user_id=$1",
        values: [user.id],
      });
      expect(tokens.rows).toHaveLength(2);
      expect(tokens.rows.every((token) => token.used_at instanceof Date)).toBe(
        true,
      );
      const sessions = await database.query({
        text: "SELECT id FROM sessions WHERE user_id=$1",
        values: [user.id],
      });
      expect(sessions.rows).toEqual([]);
      const otherSessions = await database.query({
        text: "SELECT id FROM sessions WHERE user_id=$1",
        values: [other.user.id],
      });
      expect(otherSessions.rows).toEqual([{ id: other.session.id }]);
    });
  });
});
