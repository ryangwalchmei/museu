import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import passwordReset from "models/password-reset";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  await orchestrator.deleteAllEmails();
});

describe("POST /api/v1/password-resets/validate", () => {
  describe("Anonymous user", () => {
    test("Validate the same link repeatedly without consuming it", async () => {
      const { user } = await orchestrator.createAuthenticatedUser({
        password: "old-password",
      });
      await passwordReset.requestReset({ email: user.email });
      const mail = await orchestrator.getLastEmail();
      const token = /#token=([a-f0-9]{64})/.exec(mail.text)![1];
      const response = await fetch(
        `${webserver.origin}/api/v1/password-resets/validate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({ valid: true });
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(await passwordReset.validate(token)).toEqual({ valid: true });
    });
    test("Reject an unknown token", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/password-resets/validate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: "a".repeat(64) }),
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
  });
});
