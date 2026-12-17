import { beforeAll, describe, expect, jest, test } from "@jest/globals";
import { createHash, randomBytes } from "node:crypto";
import database from "infra/database";
import email from "infra/email";
import webserver from "infra/webserver";
import password from "models/password";
import passwordChange from "models/account/password-change";
import emailChange from "models/account/email-change";
import passwordReset from "models/password-reset";
import userModel from "models/user";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});
const input = {
  current_password: "validpassword",
  new_password: "Nova senha exclusiva!",
  password_confirmation: "Nova senha exclusiva!",
};
function request(
  token?: string,
  body: unknown = input,
  headers: Record<string, string> = {},
) {
  return fetch(`${webserver.origin}/api/v1/account/password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Cookie: `session_id=${token}` } : {}),
      ...headers,
    },
    body: JSON.stringify(body),
  });
}
async function fixture() {
  return orchestrator.createAuthenticatedUser({ password: "validpassword" });
}
async function login(email: string, password: string) {
  return fetch(`${webserver.origin}/api/v1/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

describe("Minha conta — troca de senha", () => {
  test("requires an active authenticated account and JSON from the same site", async () => {
    expect((await request()).status).toBe(403);
    expect((await request("invalid")).status).toBe(401);
    const { user, session } = await fixture();
    for (const headers of [
      { Origin: "https://other.example.com" },
      { "Sec-Fetch-Site": "cross-site" },
    ] as Record<string, string>[])
      expect((await request(session.token, input, headers)).status).toBe(403);
    expect(
      (await request(session.token, input, { "Content-Type": "text/plain" }))
        .status,
    ).toBe(400);
    const read = await fetch(`${webserver.origin}/api/v1/account/password`, {
      headers: { Cookie: `session_id=${session.token}` },
    });
    expect(read.status).toBe(405);
    await database.query({
      text: "UPDATE sessions SET expires_at=now()-interval '1 second' WHERE user_id=$1",
      values: [user.id],
    });
    expect((await request(session.token)).status).toBe(401);
    expect((await userModel.findOneById(user.id)).password).toBe(user.password);
  });

  test.each(["banned_at", "deactivated_at"])(
    "rejects accounts with %s",
    async (field) => {
      const { user, session } = await fixture();
      await database.query({
        text: `UPDATE users SET ${field}=now() WHERE id=$1`,
        values: [user.id],
      });
      expect((await request(session.token)).status).toBe(401);
    },
  );

  test.each([
    null,
    [],
    {},
    { ...input, user_id: "other" },
    { ...input, new_password: "" },
    { ...input, current_password: "" },
    { ...input, current_password: 123 },
    { ...input, password_confirmation: null },
    {
      ...input,
      new_password: "a".repeat(73),
      password_confirmation: "a".repeat(73),
    },
    {
      ...input,
      new_password: "á".repeat(37),
      password_confirmation: "á".repeat(37),
    },
    { ...input, password_confirmation: "different" },
  ])(
    "rejects invalid input without changing the password: %j",
    async (body) => {
      const { user, session } = await fixture();
      const response = await request(session.token, body);
      expect(response.status).toBe(400);
      expect(response.headers.get("set-cookie")).toBeNull();
      expect((await userModel.findOneById(user.id)).password).toBe(
        user.password,
      );
    },
  );

  test("incorrect current password and reuse of the current password are rejected without expiring sessions", async () => {
    const { user, session } = await fixture();
    const wrong = await request(session.token, {
      ...input,
      current_password: "wrong",
    });
    expect(wrong.status).toBe(400);
    expect((await wrong.json()).message).toContain("incorreta");
    const same = await request(session.token, {
      ...input,
      new_password: "validpassword",
      password_confirmation: "validpassword",
    });
    expect(same.status).toBe(400);
    expect((await same.json()).message).toContain("diferente");
    expect((await userModel.findOneById(user.id)).password).toBe(user.password);
    expect(
      (
        await fetch(`${webserver.origin}/api/v1/account`, {
          headers: { Cookie: `session_id=${session.token}` },
        })
      ).status,
    ).toBe(200);
  });

  test("changes only the owner, revokes all their sessions and pending links, audits safely and sends a security notice", async () => {
    const { user, session } = await fixture();
    const other = await fixture();
    await orchestrator.createSession(user);
    const resetToken = randomBytes(32).toString("hex");
    const emailToken = randomBytes(32).toString("hex");
    await database.query({
      text: "INSERT INTO password_reset_tokens(user_id,token_hash,expires_at) VALUES($1,$2,now()+interval '15 minutes')",
      values: [user.id, createHash("sha256").update(resetToken).digest("hex")],
    });
    await database.query({
      text: "INSERT INTO email_change_tokens(user_id,token_hash,previous_email,new_email,expires_at) VALUES($1,$2,$3,$4,now()+interval '15 minutes')",
      values: [
        user.id,
        createHash("sha256").update(emailToken).digest("hex"),
        user.email,
        `${user.id}@new.example.com`,
      ],
    });
    const response = await request(session.token);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("set-cookie")).toContain("Max-Age=-1");
    const body = await response.json();
    expect(body).toEqual({
      message: "Senha alterada. Entre novamente com sua nova senha.",
      notice_sent: true,
    });
    const stored = await userModel.findOneById(user.id);
    expect(await password.compare(input.new_password, stored.password)).toBe(
      true,
    );
    expect(
      await password.compare(input.current_password, stored.password),
    ).toBe(false);
    expect(stored.password_changed_at.getTime()).toBeGreaterThan(
      new Date(user.password_changed_at).getTime(),
    );
    expect(stored.email).toBe(user.email);
    expect((await userModel.findOneById(other.user.id)).password).toBe(
      other.user.password,
    );
    expect(
      (
        await database.query({
          text: "SELECT id FROM sessions WHERE user_id=$1",
          values: [user.id],
        })
      ).rowCount,
    ).toBe(0);
    expect((await request(session.token)).status).toBe(401);
    await expect(passwordReset.validate(resetToken)).rejects.toThrow();
    await expect(emailChange.validate(emailToken)).rejects.toThrow();
    const audit = await database.query({
      text: "SELECT * FROM audit_events WHERE entity_type='users' AND entity_id=$1 AND actor_user_id=$1",
      values: [user.id],
    });
    expect(audit.rowCount).toBe(1);
    for (const secret of [
      user.password,
      stored.password,
      input.new_password,
      input.current_password,
      session.token,
    ])
      expect(JSON.stringify(audit.rows)).not.toContain(secret);
    const notices = (await orchestrator.getAllEmails()).filter(
      (item: { subject: string; recipients: string[] }) =>
        item.subject === "Sua senha foi alterada | Museu Flora" &&
        item.recipients.some((to) => to.includes(user.email)),
    );
    expect(notices).toHaveLength(1);
    expect(notices[0].text).not.toContain(input.new_password);
    expect((await login(user.email, input.current_password)).status).toBe(401);
    expect((await login(user.email, input.new_password)).status).toBe(201);
  });

  test("accepts the 72-byte boundary and preserves intentional spaces", async () => {
    const { user, session } = await fixture();
    const newPassword = ` ${"á".repeat(35)} `;
    expect(Buffer.byteLength(newPassword)).toBe(72);
    expect(
      (
        await request(session.token, {
          ...input,
          new_password: newPassword,
          password_confirmation: newPassword,
        })
      ).status,
    ).toBe(200);
    expect((await login(user.email, newPassword)).status).toBe(201);
    expect((await login(user.email, newPassword.trim())).status).toBe(401);
  });

  test("limits failed attempts across sessions and permits a retry after the window", async () => {
    const { user, session } = await fixture();
    for (let i = 0; i < 5; i++)
      expect(
        (await request(session.token, { ...input, current_password: "wrong" }))
          .status,
      ).toBe(400);
    const another = await orchestrator.createSession(user);
    const blocked = await request(another.token);
    expect((await blocked.json()).message).toContain("15 minutos");
    expect((await userModel.findOneById(user.id)).password).toBe(user.password);
    await database.query({
      text: "UPDATE account_security_attempts SET created_at=created_at-interval '16 minutes' WHERE user_id=$1",
      values: [user.id],
    });
    expect((await request(another.token)).status).toBe(200);
  });

  test("serializes concurrent changes so only one succeeds", async () => {
    const { user, session } = await fixture();
    const second = await orchestrator.createSession(user);
    const results = await Promise.all([
      request(session.token),
      request(second.token),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 401]);
  });

  test("a mail failure does not undo a committed password change", async () => {
    const { user, session } = await fixture();
    const delivery = jest
      .spyOn(email, "send")
      .mockRejectedValue(new Error("SMTP unavailable"));
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await passwordChange.change(session.token, input)).toMatchObject({
        notice_sent: false,
      });
      expect(
        await password.compare(
          input.new_password,
          (await userModel.findOneById(user.id)).password,
        ),
      ).toBe(true);
      expect(log).toHaveBeenCalledWith(
        "Falha na entrega do aviso de alteração de senha.",
      );
    } finally {
      delivery.mockRestore();
      log.mockRestore();
    }
  });
});
