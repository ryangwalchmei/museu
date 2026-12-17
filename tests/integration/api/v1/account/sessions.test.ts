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

function request(
  token?: string,
  path = "",
  method = "GET",
  headers: Record<string, string> = {},
) {
  return fetch(`${webserver.origin}/api/v1/account/sessions${path}`, {
    method,
    headers: {
      ...(token ? { Cookie: `session_id=${token}` } : {}),
      ...headers,
    },
  });
}
async function accountStatus(token: string) {
  return (
    await fetch(`${webserver.origin}/api/v1/account`, {
      headers: { Cookie: `session_id=${token}` },
    })
  ).status;
}

describe("Minha conta — sessões", () => {
  test.each(["GET", "DELETE"])(
    "requires authentication for %s",
    async (method) => {
      expect((await request(undefined, "", method)).status).toBe(403);
      expect((await request("invalid", "", method)).status).toBe(401);
      const { user, session } = await orchestrator.createAuthenticatedUser();
      await database.query({
        text: "UPDATE sessions SET expires_at=now()-interval '1 second' WHERE user_id=$1",
        values: [user.id],
      });
      expect((await request(session.token, "", method)).status).toBe(401);
      expect(
        (await request(session.token, `/${session.id}`, "DELETE")).status,
      ).toBe(401);
    },
  );

  test.each(["banned_at", "deactivated_at"])(
    "rejects accounts with %s",
    async (field) => {
      const { user, session } = await orchestrator.createAuthenticatedUser();
      await database.query({
        text: `UPDATE users SET ${field}=now() WHERE id=$1`,
        values: [user.id],
      });
      for (const [path, method] of [
        ["", "GET"],
        ["", "DELETE"],
        [`/${session.id}`, "DELETE"],
      ])
        expect((await request(session.token, path, method)).status).toBe(401);
    },
  );

  test("rejects accounts without read:session", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    await database.query({
      text: "UPDATE users SET role_id=NULL, features=ARRAY[]::varchar[] WHERE id=$1",
      values: [user.id],
    });
    expect((await request(session.token)).status).toBe(403);
    expect((await request(session.token, "", "DELETE")).status).toBe(403);
  });

  test("lists only the owner's active sessions, marks the current one, and never exposes tokens", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const another = await orchestrator.createSession(user);
    const expired = await orchestrator.createSession(user);
    const foreign = await orchestrator.createAuthenticatedUser();
    await database.query({
      text: "UPDATE sessions SET expires_at=now()-interval '1 second' WHERE id=$1",
      values: [expired.id],
    });
    const response = await request(session.token);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const body = await response.json();
    expect(body.sessions).toHaveLength(2);
    expect(body.sessions.map((item: { id: string }) => item.id)).toEqual([
      session.id,
      another.id,
    ]);
    expect(body.sessions[0].is_current).toBe(true);
    expect(body.sessions[1].is_current).toBe(false);
    for (const item of body.sessions) {
      expect(Object.keys(item).sort()).toEqual([
        "created_at",
        "device",
        "display_name",
        "expires_at",
        "id",
        "is_current",
        "last_seen_at",
      ]);
      expect(Number.isNaN(Date.parse(item.created_at))).toBe(false);
      expect(Number.isNaN(Date.parse(item.expires_at))).toBe(false);
    }
    for (const secret of [
      session.token,
      another.token,
      expired.id,
      foreign.user.id,
      foreign.session.token,
    ])
      expect(JSON.stringify(body)).not.toContain(secret);
  });

  test("rejects cross-site revocation and unsupported methods without changing sessions", async () => {
    const { session } = await orchestrator.createAuthenticatedUser();
    for (const path of ["", `/${session.id}`]) {
      for (const headers of [
        { Origin: "https://other.example.com" },
        { "Sec-Fetch-Site": "cross-site" },
      ] as Record<string, string>[])
        expect(
          (await request(session.token, path, "DELETE", headers)).status,
        ).toBe(403);
      expect((await request(session.token, path, "POST")).status).toBe(405);
      expect((await request(session.token, path, "PATCH")).status).toBe(
        path ? 400 : 405,
      );
    }
    expect((await request(session.token, `/${session.id}`)).status).toBe(405);
    expect(await accountStatus(session.token)).toBe(200);
  });

  test("rejects malformed IDs and hides foreign, missing and expired sessions", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const foreign = await orchestrator.createAuthenticatedUser();
    const expired = await orchestrator.createSession(user);
    await database.query({
      text: "UPDATE sessions SET expires_at=now()-interval '1 second' WHERE id=$1",
      values: [expired.id],
    });
    expect((await request(session.token, "/not-a-uuid", "DELETE")).status).toBe(
      400,
    );
    const bodies = [];
    for (const id of [foreign.session.id, randomUUID(), expired.id]) {
      const response = await request(session.token, `/${id}`, "DELETE");
      expect(response.status).toBe(404);
      expect(response.headers.get("set-cookie")).toBeNull();
      bodies.push(await response.json());
    }
    expect(bodies[0]).toEqual(bodies[1]);
    expect(bodies[1]).toEqual(bodies[2]);
    expect(await accountStatus(foreign.session.token)).toBe(200);
    expect(await accountStatus(session.token)).toBe(200);
  });

  test("revokes another session immediately while preserving the current session and cookie", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const another = await orchestrator.createSession(user);
    const response = await request(session.token, `/${another.id}`, "DELETE");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(await response.json()).toEqual({
      message: "Sessão encerrada.",
      signed_out: false,
    });
    expect(await accountStatus(another.token)).toBe(401);
    expect(await accountStatus(session.token)).toBe(200);
    expect(
      (await request(session.token, `/${another.id}`, "DELETE")).status,
    ).toBe(404);
    expect((await (await request(session.token)).json()).sessions).toHaveLength(
      1,
    );
  });

  test("revokes the current session, clears its cookie and preserves other logins", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const another = await orchestrator.createSession(user);
    const response = await request(session.token, `/${session.id}`, "DELETE");
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=-1");
    expect((await response.json()).signed_out).toBe(true);
    expect(await accountStatus(session.token)).toBe(401);
    expect(await accountStatus(another.token)).toBe(200);
  });

  test("signs out all devices for this account only, without changing profile or password", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const another = await orchestrator.createSession(user);
    const foreign = await orchestrator.createAuthenticatedUser();
    const response = await request(session.token, "", "DELETE");
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("Max-Age=-1");
    expect(await response.json()).toEqual({
      message: "Todas as sessões foram encerradas.",
      signed_out: true,
    });
    for (const token of [session.token, another.token])
      expect(await accountStatus(token)).toBe(401);
    expect(await accountStatus(foreign.session.token)).toBe(200);
    expect(
      (
        await database.query({
          text: "SELECT id FROM sessions WHERE user_id=$1",
          values: [user.id],
        })
      ).rowCount,
    ).toBe(0);
    const stored = (
      await database.query({
        text: "SELECT username, email, password FROM users WHERE id=$1",
        values: [user.id],
      })
    ).rows[0];
    expect(stored).toEqual({
      username: user.username,
      email: user.email,
      password: user.password,
    });
  });

  test("serializes simultaneous sign-outs and rechecks authorization after locking", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const another = await orchestrator.createSession(user);
    const results = await Promise.all([
      request(session.token, "", "DELETE"),
      request(another.token, "", "DELETE"),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 401]);
    expect(await accountStatus(session.token)).toBe(401);
    expect(await accountStatus(another.token)).toBe(401);
  });
});
