import { beforeAll, describe, expect, test } from "@jest/globals";
import { createHash } from "node:crypto";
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

describe("POST /api/v1/password-resets", () => {
  describe("Anonymous user", () => {
    test("Send a recovery link and store only its hash", async () => {
      const { user } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/password-resets`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: user.email.toUpperCase() }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        message:
          "Se este e-mail estiver associado a uma conta habilitada, você receberá um link para redefinir sua senha.",
      });
      const mail = await orchestrator.getLastEmail();
      expect(mail.recipients).toEqual([`<${user.email}>`]);
      expect(mail.subject).toBe("Redefina sua senha | Museu Flora");
      const token = /#token=([a-f0-9]{64})/.exec(mail.text)![1];
      expect(mail.text).toContain(
        `${webserver.origin}/auth/redefinir-senha#token=${token}`,
      );
      const stored = await database.query({
        text: "SELECT * FROM password_reset_tokens WHERE user_id=$1",
        values: [user.id],
      });
      expect(stored.rows[0].token_hash).toBe(
        createHash("sha256").update(token).digest("hex"),
      );
      expect(stored.rows[0].used_at).toBeNull();
      expect(
        stored.rows[0].expires_at.getTime() -
          stored.rows[0].created_at.getTime(),
      ).toBeLessThanOrEqual(passwordReset.EXPIRATION_IN_MILLISECONDS + 1000);
    });
    test("Return the same confirmation for an unknown address without sending email", async () => {
      const count = (await orchestrator.getAllEmails()).length;
      const response = await fetch(
        `${webserver.origin}/api/v1/password-resets`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "unknown@example.test" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        message:
          "Se este e-mail estiver associado a uma conta habilitada, você receberá um link para redefinir sua senha.",
      });
      expect((await orchestrator.getAllEmails()).length).toBe(count);
    });
    test("Reject an invalid email", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/password-resets`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: [] }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O e-mail informado é inválido.",
        action: "Informe um e-mail válido para recuperar sua senha.",
        status_code: 400,
      });
    });
    test("Do not let an expired session cookie prevent recovery", async () => {
      const { user } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/password-resets`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: "session_id=expired",
          },
          body: JSON.stringify({ email: user.email }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        message:
          "Se este e-mail estiver associado a uma conta habilitada, você receberá um link para redefinir sua senha.",
      });
    });
    test("Send only one email for concurrent requests for the same account", async () => {
      const { user } = await orchestrator.createAuthenticatedUser();
      const count = (await orchestrator.getAllEmails()).length;
      const responses = await Promise.all(
        [1, 2].map(() =>
          fetch(`${webserver.origin}/api/v1/password-resets`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: user.email }),
          }),
        ),
      );
      const bodies = await Promise.all(
        responses.map((response) => response.json()),
      );
      expect(responses.map((response) => response.status)).toEqual([200, 200]);
      expect(bodies).toEqual([
        {
          message:
            "Se este e-mail estiver associado a uma conta habilitada, você receberá um link para redefinir sua senha.",
        },
        {
          message:
            "Se este e-mail estiver associado a uma conta habilitada, você receberá um link para redefinir sua senha.",
        },
      ]);
      expect((await orchestrator.getAllEmails()).length).toBe(count + 1);
    });
  });
  describe("Default user", () => {
    test("Do not recover an account that has not been activated", async () => {
      const user = await orchestrator.createUser();
      const count = (await orchestrator.getAllEmails()).length;
      const response = await fetch(
        `${webserver.origin}/api/v1/password-resets`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: user.email }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        message:
          "Se este e-mail estiver associado a uma conta habilitada, você receberá um link para redefinir sua senha.",
      });
      expect((await orchestrator.getAllEmails()).length).toBe(count);
    });
  });
  describe("Privileged user", () => {
    test("Do not recover a blocked account even if it retains login permission", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["read:users"],
      });
      await database.query({
        text: "UPDATE users SET banned_at=now() WHERE id=$1",
        values: [user.id],
      });
      const count = (await orchestrator.getAllEmails()).length;
      const response = await fetch(
        `${webserver.origin}/api/v1/password-resets`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({ email: user.email }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        message:
          "Se este e-mail estiver associado a uma conta habilitada, você receberá um link para redefinir sua senha.",
      });
      expect((await orchestrator.getAllEmails()).length).toBe(count);
    });
  });
});
