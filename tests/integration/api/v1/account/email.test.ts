import { beforeAll, describe, expect, jest, test } from "@jest/globals";
import { createHash } from "node:crypto";
import database from "infra/database";
import email from "infra/email";
import emailChange from "models/account/email-change";
import webserver from "infra/webserver";
import passwordReset from "models/password-reset";
import userModel from "models/user";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});
function request(
  path: string,
  method: string,
  body?: unknown,
  token?: string,
  headers: Record<string, string> = {},
) {
  return fetch(`${webserver.origin}/api/v1/account/email${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Cookie: `session_id=${token}` } : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
async function fixture() {
  const account = await orchestrator.createAuthenticatedUser({
    password: "validpassword",
    features: ["update:user"],
  });
  await database.query({
    text: "UPDATE users SET password_changed_at=now()-interval '1 day' WHERE id=$1",
    values: [account.user.id],
  });
  return account;
}
async function issue(
  account: Awaited<ReturnType<typeof fixture>>,
  newEmail = `${account.user.id}@new.example.com`,
) {
  const response = await request(
    "",
    "POST",
    { new_email: newEmail, current_password: "validpassword" },
    account.session.token,
  );
  expect(response.status).toBe(202);
  const body = await response.json();
  expect(body.pending.new_email).toBe(newEmail.toLowerCase());
  const messages = await orchestrator.getAllEmails();
  const delivery = messages
    .filter(
      (message: { text: string; recipients: string[] }) =>
        message.text.includes("/auth/confirmar-email#token=") &&
        message.recipients?.some((to: string) =>
          to.includes(newEmail.toLowerCase()),
        ),
    )
    .pop();
  expect(delivery).toBeDefined();
  const token = delivery.text.match(/#token=([a-f0-9]{64})/)[1] as string;
  expect(JSON.stringify(body)).not.toContain(token);
  return { token, newEmail: newEmail.toLowerCase() };
}
async function ageRequest(userId: string) {
  await database.query({
    text: "UPDATE email_change_tokens SET created_at=created_at-interval '2 minutes' WHERE user_id=$1",
    values: [userId],
  });
}

describe("Minha conta — confirmação de e-mail", () => {
  test("a failed delivery invalidates the unsent confirmation token", async () => {
    const account = await fixture();
    const delivery = jest
      .spyOn(email, "send")
      .mockRejectedValue(new Error("SMTP unavailable"));
    try {
      await expect(
        emailChange.request(account.session.token, {
          new_email: `${account.user.id}@outage.example.com`,
          current_password: "validpassword",
        }),
      ).rejects.toThrow("Não foi possível enviar");
      expect(await emailChange.pending(account.session.token)).toEqual({
        pending: null,
      });
      expect((await userModel.findOneById(account.user.id)).email).toBe(
        account.user.email,
      );
    } finally {
      delivery.mockRestore();
    }
  });

  test("a security-notice outage does not undo the confirmed change", async () => {
    const account = await fixture();
    const change = await issue(account);
    const delivery = jest
      .spyOn(email, "send")
      .mockRejectedValue(new Error("SMTP unavailable"));
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await emailChange.confirm(change.token)).toMatchObject({
        notice_sent: false,
      });
      expect((await userModel.findOneById(account.user.id)).email).toBe(
        change.newEmail,
      );
      expect(log).toHaveBeenCalledWith(
        "Falha na entrega do aviso de alteração de e-mail.",
      );
    } finally {
      delivery.mockRestore();
      log.mockRestore();
    }
  });

  test("requires an authenticated account and protects mutation origins", async () => {
    expect((await request("", "GET")).status).toBe(403);
    expect((await request("", "POST", {})).status).toBe(403);
    expect((await request("", "DELETE")).status).toBe(403);
    expect((await request("", "GET", undefined, "invalid")).status).toBe(401);
    const account = await fixture();
    for (const headers of [
      { Origin: "https://other.example.com" },
      { "Sec-Fetch-Site": "cross-site" },
    ] as Record<string, string>[]) {
      expect(
        (await request("", "POST", {}, account.session.token, headers)).status,
      ).toBe(403);
      expect(
        (await request("/confirm", "POST", {}, undefined, headers)).status,
      ).toBe(403);
    }
    expect(
      (
        await request("", "POST", {}, account.session.token, {
          "Content-Type": "text/plain",
        })
      ).status,
    ).toBe(400);
  });

  test("keeps the original email until explicit confirmation, stores a hash and shows only this user's pending request", async () => {
    const account = await fixture();
    const other = await fixture();
    const change = await issue(account);
    expect((await userModel.findOneById(account.user.id)).email).toBe(
      account.user.email,
    );
    const result = await database.query({
      text: "SELECT * FROM email_change_tokens WHERE user_id=$1",
      values: [account.user.id],
    });
    expect(result.rows[0].token_hash).toBe(
      createHash("sha256").update(change.token).digest("hex"),
    );
    expect(JSON.stringify(result.rows)).not.toContain(change.token);
    const status = await request("", "GET", undefined, account.session.token);
    expect(status.headers.get("cache-control")).toContain("no-store");
    expect((await status.json()).pending.new_email).toBe(change.newEmail);
    expect(
      await (await request("", "GET", undefined, other.session.token)).json(),
    ).toEqual({ pending: null });
    expect(
      (await request("/validate", "POST", { token: change.token })).status,
    ).toBe(200);
    expect((await request("/confirm", "GET")).status).toBe(405);
    expect(
      (await fetch(`${webserver.origin}/auth/confirmar-email`)).status,
    ).toBe(200);
    expect((await userModel.findOneById(account.user.id)).email).toBe(
      account.user.email,
    );
  });

  test("confirms once, revokes sessions and former-mailbox recovery links, records an audit and notifies both addresses", async () => {
    const account = await fixture();
    const other = await fixture();
    await orchestrator.createSession(account.user);
    await passwordReset.requestReset({ email: account.user.email });
    const change = await issue(account);
    const response = await request("/confirm", "POST", { token: change.token });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ notice_sent: true });
    const stored = await userModel.findOneById(account.user.id);
    expect(stored.email).toBe(change.newEmail);
    expect(stored.email_verified_at).toBeInstanceOf(Date);
    expect(stored.password).toBe(account.user.password);
    expect(
      (await request("", "GET", undefined, account.session.token)).status,
    ).toBe(401);
    const sessions = await database.query({
      text: "SELECT * FROM sessions WHERE user_id=$1",
      values: [account.user.id],
    });
    expect(sessions.rowCount).toBe(0);
    expect(
      (await request("", "GET", undefined, other.session.token)).status,
    ).toBe(200);
    const reset = await database.query({
      text: "SELECT used_at FROM password_reset_tokens WHERE user_id=$1",
      values: [account.user.id],
    });
    expect(reset.rows[0].used_at).toBeInstanceOf(Date);
    expect(
      (await request("/confirm", "POST", { token: change.token })).status,
    ).toBe(404);
    expect(
      (await request("/validate", "POST", { token: change.token })).status,
    ).toBe(404);
    const events = await database.query({
      text: "SELECT * FROM audit_events WHERE entity_type='users' AND entity_id=$1 AND actor_user_id=$1",
      values: [account.user.id],
    });
    expect(events.rowCount).toBe(1);
    expect(JSON.stringify(events.rows)).not.toContain(change.token);
    expect(JSON.stringify(events.rows)).not.toContain(account.user.password);
    const notices = (await orchestrator.getAllEmails()).filter(
      (message: { subject: string; recipients: string[] }) =>
        message.subject === "Seu e-mail foi alterado | Museu Flora" &&
        message.recipients.some(
          (to) =>
            to.includes(change.newEmail) || to.includes(account.user.email),
        ),
    );
    expect(notices).toHaveLength(2);
    const login = await fetch(`${webserver.origin}/api/v1/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: change.newEmail,
        password: "validpassword",
      }),
    });
    expect(login.status).toBe(201);
  });

  test.each([
    null,
    [],
    {},
    { new_email: "invalid", current_password: "validpassword" },
    { new_email: "a@example.com", current_password: 4 },
    { new_email: "a@example.com", current_password: "" },
    { new_email: "a@example.com", current_password: "x".repeat(73) },
    {
      new_email: "a@example.com",
      current_password: "validpassword",
      user_id: "other",
    },
  ])("rejects invalid input %j", async (input) => {
    const account = await fixture();
    expect(
      (await request("", "POST", input, account.session.token)).status,
    ).toBe(400);
  });

  test("wrong passwords are counted without logging out the account; the limit persists across sessions", async () => {
    const account = await fixture();
    for (let index = 0; index < 5; index++) {
      const result = await request(
        "",
        "POST",
        { new_email: "valid@example.com", current_password: "wrong" },
        account.session.token,
      );
      expect(result.status).toBe(400);
      expect((await result.json()).message).toContain("incorreta");
    }
    const second = await orchestrator.createSession(account.user);
    const blocked = await request(
      "",
      "POST",
      { new_email: "valid@example.com", current_password: "validpassword" },
      second.token,
    );
    expect((await blocked.json()).message).toContain("15 minutos");
    expect(
      (await request("", "GET", undefined, account.session.token)).status,
    ).toBe(200);
  });

  test("rejects the current address, occupied addresses and repeated sends within one minute", async () => {
    const account = await fixture();
    const other = await fixture();
    for (const email of [
      account.user.email.toUpperCase(),
      other.user.email.toUpperCase(),
    ]) {
      expect(
        (
          await request(
            "",
            "POST",
            { new_email: email, current_password: "validpassword" },
            account.session.token,
          )
        ).status,
      ).toBe(400);
    }
    const change = await issue(account);
    const limited = await request(
      "",
      "POST",
      { new_email: change.newEmail, current_password: "validpassword" },
      account.session.token,
    );
    expect((await limited.json()).message).toContain("um minuto");
    expect(
      (await request("/validate", "POST", { token: change.token })).status,
    ).toBe(200);
  });

  test("cancels only the owner's request and invalidates previous links on resend", async () => {
    const account = await fixture();
    const other = await fixture();
    const first = await issue(account);
    await request("", "DELETE", undefined, other.session.token);
    expect(
      (await request("/validate", "POST", { token: first.token })).status,
    ).toBe(200);
    await ageRequest(account.user.id);
    const second = await issue(
      account,
      `${account.user.id}@second.example.com`,
    );
    expect(
      (await request("/validate", "POST", { token: first.token })).status,
    ).toBe(404);
    expect(
      (await request("", "DELETE", undefined, account.session.token)).status,
    ).toBe(200);
    expect(
      (await request("/confirm", "POST", { token: second.token })).status,
    ).toBe(404);
    expect((await userModel.findOneById(account.user.id)).email).toBe(
      account.user.email,
    );
  });

  test.each([
    "expired",
    "password_changed",
    "email_changed",
    "banned",
    "deactivated",
  ])("rejects a token when %s", async (state) => {
    const account = await fixture();
    const change = await issue(account);
    const queries: Record<string, string> = {
      expired:
        "UPDATE email_change_tokens SET expires_at=now()-interval '1 second' WHERE user_id=$1",
      password_changed:
        "UPDATE users SET password_changed_at=clock_timestamp() WHERE id=$1",
      email_changed:
        "UPDATE users SET email='changed-'||id||'@example.com' WHERE id=$1",
      banned: "UPDATE users SET banned_at=now() WHERE id=$1",
      deactivated: "UPDATE users SET deactivated_at=now() WHERE id=$1",
    };
    await database.query({ text: queries[state], values: [account.user.id] });
    expect(
      (await request("/validate", "POST", { token: change.token })).status,
    ).toBe(404);
    expect(
      (await request("/confirm", "POST", { token: change.token })).status,
    ).toBe(404);
    expect((await userModel.findOneById(account.user.id)).email).not.toBe(
      change.newEmail,
    );
  });

  test("rechecks email availability at confirmation and serializes token consumption", async () => {
    const account = await fixture();
    const change = await issue(account);
    await orchestrator.createUser({ email: change.newEmail.toUpperCase() });
    expect(
      (await request("/confirm", "POST", { token: change.token })).status,
    ).toBe(400);
    const second = await fixture();
    const valid = await issue(second);
    const results = await Promise.all([
      request("/confirm", "POST", { token: valid.token }),
      request("/confirm", "POST", { token: valid.token }),
    ]);
    expect(results.map((response) => response.status).sort()).toEqual([
      200, 404,
    ]);
  });

  test("only one of two accounts can claim the same case-insensitive email concurrently", async () => {
    const first = await fixture();
    const second = await fixture();
    const destination = `${first.user.id}@race.example.com`;
    const a = await issue(first, destination);
    const b = await issue(second, destination.toUpperCase());
    const results = await Promise.all([
      request("/confirm", "POST", { token: a.token }),
      request("/confirm", "POST", { token: b.token }),
    ]);
    expect(results.map((response) => response.status).sort()).toEqual([
      200, 400,
    ]);
  });

  test.each(["email", "password"])(
    "the generic user endpoint cannot bypass self-service %s safeguards, even for administrators",
    async (field) => {
      const account = await orchestrator.createAuthenticatedUser({
        features: ["update:user", "update:user:others"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${account.user.username.toUpperCase()}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${account.session.token}`,
          },
          body: JSON.stringify({
            [field]: field === "email" ? "bypass@example.com" : "bypass",
            phone: "not saved",
          }),
        },
      );
      expect(response.status).toBe(400);
      const stored = await userModel.findOneById(account.user.id);
      expect(stored.email).toBe(account.user.email);
      expect(stored.password).toBe(account.user.password);
      expect(stored.phone).toBe(account.user.phone);
    },
  );
});
