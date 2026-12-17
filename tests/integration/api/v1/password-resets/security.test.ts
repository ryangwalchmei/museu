import { beforeAll, describe, expect, jest, test } from "@jest/globals";
import { createHash, randomBytes } from "node:crypto";
import database from "infra/database";
import email from "infra/email";
import webserver from "infra/webserver";
import password from "models/password";
import passwordReset from "models/password-reset";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  await orchestrator.deleteAllEmails();
});

async function issue(emailAddress: string) {
  await passwordReset.requestReset({ email: emailAddress });
  const mail = await orchestrator.getLastEmail();
  return /#token=([a-f0-9]{64})/.exec(mail.text)![1];
}

describe("Password recovery security", () => {
  test("cancels pending email changes, audits without secrets and delivers one security notice", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const other = await orchestrator.createAuthenticatedUser();
    const emailToken = randomBytes(32).toString("hex");
    for (const account of [user, other.user]) {
      await database.query({
        text: "INSERT INTO email_change_tokens(user_id,token_hash,previous_email,new_email,expires_at) VALUES($1,$2,$3,$4,now()+interval '15 minutes')",
        values: [
          account.id,
          createHash("sha256")
            .update(emailToken + account.id)
            .digest("hex"),
          account.email,
          `${account.id}@new.example.test`,
        ],
      });
    }
    const token = await issue(user.email);
    const input = {
      token,
      password: "recovered-password",
      password_confirmation: "recovered-password",
    };
    const response = await fetch(`${webserver.origin}/api/v1/password-resets`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: "session_id=expired",
      },
      body: JSON.stringify(input),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ notice_sent: true });
    const pending = await database.query({
      text: "SELECT user_id,used_at FROM email_change_tokens WHERE user_id=ANY($1::uuid[])",
      values: [[user.id, other.user.id]],
    });
    expect(
      pending.rows.find((row) => row.user_id === user.id)?.used_at,
    ).toBeInstanceOf(Date);
    expect(
      pending.rows.find((row) => row.user_id === other.user.id)?.used_at,
    ).toBeNull();
    const stored = await database.query({
      text: "SELECT password FROM users WHERE id=$1",
      values: [user.id],
    });
    const audit = await database.query({
      text: "SELECT * FROM audit_events WHERE entity_type='users' AND entity_id=$1 AND actor_user_id=$1",
      values: [user.id],
    });
    expect(audit.rowCount).toBe(1);
    for (const secret of [
      input.password,
      token,
      emailToken,
      session.token,
      user.password,
      stored.rows[0].password,
      user.email,
    ]) {
      expect(JSON.stringify(audit.rows)).not.toContain(secret);
    }
    await expect(passwordReset.reset(input)).rejects.toThrow();
    const notices = (await orchestrator.getAllEmails()).filter(
      (mail: { subject: string; recipients: string[] }) =>
        mail.subject === "Sua senha foi alterada | Museu Flora" &&
        mail.recipients.includes(`<${user.email}>`),
    );
    expect(notices).toHaveLength(1);
    expect(notices[0].text).toContain("sessões anteriores foram encerradas");
    expect(notices[0].text).not.toContain(input.password);
    expect(notices[0].text).not.toContain(token);
  });

  test("a failed notice does not undo the password change or session revocation", async () => {
    const { user } = await orchestrator.createAuthenticatedUser();
    const token = await issue(user.email);
    const delivery = jest
      .spyOn(email, "send")
      .mockRejectedValue(new Error("SMTP unavailable"));
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(
        await passwordReset.reset({
          token,
          password: "changed-despite-smtp",
          password_confirmation: "changed-despite-smtp",
        }),
      ).toMatchObject({ notice_sent: false });
      const stored = await database.query({
        text: "SELECT password FROM users WHERE id=$1",
        values: [user.id],
      });
      expect(
        await password.compare("changed-despite-smtp", stored.rows[0].password),
      ).toBe(true);
      expect(
        (
          await database.query({
            text: "SELECT id FROM sessions WHERE user_id=$1",
            values: [user.id],
          })
        ).rowCount,
      ).toBe(0);
      await expect(passwordReset.validate(token)).rejects.toThrow();
      expect(log).toHaveBeenCalledWith(
        "Falha na entrega do aviso de alteração de senha.",
      );
    } finally {
      delivery.mockRestore();
      log.mockRestore();
    }
  });

  test("keeps the resend limit after SMTP fails and allows recovery after the cooldown", async () => {
    const { user } = await orchestrator.createAuthenticatedUser();
    const delivery = jest
      .spyOn(email, "send")
      .mockRejectedValue(new Error("SMTP unavailable"));
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      const first = await passwordReset.requestReset({ email: user.email });
      expect(await passwordReset.requestReset({ email: user.email })).toEqual(
        first,
      );
      expect(delivery).toHaveBeenCalledTimes(1);
      expect(
        (
          await database.query({
            text: "SELECT id FROM password_reset_tokens WHERE user_id=$1",
            values: [user.id],
          })
        ).rowCount,
      ).toBe(0);
      expect(
        (
          await database.query({
            text: "SELECT id FROM account_security_attempts WHERE user_id=$1 AND action='password_reset'",
            values: [user.id],
          })
        ).rowCount,
      ).toBe(1);
    } finally {
      delivery.mockRestore();
      log.mockRestore();
    }
    await database.query({
      text: "UPDATE account_security_attempts SET created_at=clock_timestamp()-interval '61 seconds' WHERE user_id=$1",
      values: [user.id],
    });
    expect(await passwordReset.validate(await issue(user.email))).toEqual({
      valid: true,
    });
  });

  test("limits requests to five in fifteen minutes without revealing that limit to other visitors", async () => {
    const { user } = await orchestrator.createAuthenticatedUser();
    await database.query({
      text: "INSERT INTO account_security_attempts(user_id,action,created_at) SELECT $1,'password_reset',clock_timestamp()-interval '2 minutes' FROM generate_series(1,4)",
      values: [user.id],
    });
    await issue(user.email);
    await database.query({
      text: "UPDATE account_security_attempts SET created_at=clock_timestamp()-interval '2 minutes' WHERE user_id=$1",
      values: [user.id],
    });
    const count = (await orchestrator.getAllEmails()).length;
    const limited = await passwordReset.requestReset({ email: user.email });
    expect(limited).toEqual(
      await passwordReset.requestReset({ email: "unknown@example.test" }),
    );
    expect((await orchestrator.getAllEmails()).length).toBe(count);
    await database.query({
      text: "UPDATE account_security_attempts SET created_at=clock_timestamp()-interval '16 minutes' WHERE user_id=$1",
      values: [user.id],
    });
    await issue(user.email);
    expect((await orchestrator.getAllEmails()).length).toBe(count + 1);
  });

  test("rejects an unactivated account even when it retains login permission", async () => {
    const { user } = await orchestrator.createAuthenticatedUser();
    const token = await issue(user.email);
    await database.query({
      text: "UPDATE users SET features=array_append(features,'read:activation_token') WHERE id=$1",
      values: [user.id],
    });
    const count = (await orchestrator.getAllEmails()).length;
    await passwordReset.requestReset({ email: user.email });
    expect((await orchestrator.getAllEmails()).length).toBe(count);
    await expect(passwordReset.validate(token)).rejects.toThrow();
    await expect(
      passwordReset.reset({
        token,
        password: "denied",
        password_confirmation: "denied",
      }),
    ).rejects.toThrow();
  });

  test("rejects a token issued before a change within the same millisecond", async () => {
    const { user } = await orchestrator.createAuthenticatedUser();
    const token = await issue(user.email);
    await database.query({
      text: "UPDATE users SET password_changed_at=date_trunc('milliseconds',clock_timestamp())+interval '900 microseconds' WHERE id=$1",
      values: [user.id],
    });
    await database.query({
      text: "UPDATE password_reset_tokens SET created_at=(SELECT password_changed_at-interval '100 microseconds' FROM users WHERE id=$1) WHERE user_id=$1",
      values: [user.id],
    });
    await expect(passwordReset.validate(token)).rejects.toThrow();
    await expect(
      passwordReset.reset({
        token,
        password: "denied",
        password_confirmation: "denied",
      }),
    ).rejects.toThrow();
  });

  test.each([
    ["", "POST"],
    ["", "PATCH"],
    ["/validate", "POST"],
  ])(
    "protects %s %s requests from cross-site and non-JSON submissions",
    async (path, method) => {
      const submissions: Record<string, string>[] = [
        {
          "Content-Type": "application/json",
          Origin: "https://other.example.test",
        },
        { "Content-Type": "application/json", "Sec-Fetch-Site": "cross-site" },
        { "Content-Type": "text/plain" },
      ];
      for (const headers of submissions) {
        const response = await fetch(
          `${webserver.origin}/api/v1/password-resets${path}`,
          { method, headers, body: "{}" },
        );
        expect(response.status).toBe(
          headers["Content-Type"] === "text/plain" ? 400 : 403,
        );
        expect(response.headers.get("cache-control")).toContain("no-store");
      }
    },
  );
});
