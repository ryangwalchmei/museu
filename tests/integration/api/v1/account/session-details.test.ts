import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import database from "infra/database";
import webserver from "infra/webserver";
import sessionModel from "models/session";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});
const chrome =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
async function list(token: string) {
  const response = await fetch(`${webserver.origin}/api/v1/account/sessions`, {
    headers: { Cookie: `session_id=${token}` },
  });
  expect(response.status).toBe(200);
  return (await response.json()).sessions;
}
function rename(
  token: string | undefined,
  id: string,
  body: unknown = { display_name: "Notebook do Ryan" },
  headers: Record<string, string> = {},
) {
  return fetch(`${webserver.origin}/api/v1/account/sessions/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Cookie: `session_id=${token}` } : {}),
      ...headers,
    },
    body: JSON.stringify(body),
  });
}
async function stored(id: string) {
  return (
    await database.query({
      text: "SELECT * FROM sessions WHERE id=$1",
      values: [id],
    })
  ).rows[0];
}

describe("Session details", () => {
  test("captures descriptive login metadata, ignores client IP/location claims and exposes it only to the owner", async () => {
    const { user } = await orchestrator.createAuthenticatedUser({
      password: "validpassword",
    });
    const login = await fetch(`${webserver.origin}/api/v1/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": chrome,
        "X-Forwarded-For": "8.8.8.8",
        "X-Vercel-IP-City": "Fake city",
      },
      body: JSON.stringify({
        email: user.email,
        password: "validpassword",
        device: {
          model: "Example model",
          ip: "8.8.8.8",
          location: "Fake city",
          token: "secret",
        },
      }),
    });
    expect(login.status).toBe(201);
    const created = await login.json();
    expect(created).not.toHaveProperty("client_info");
    const data = await stored(created.id);
    expect(data.client_info).toEqual({
      browser: "Chrome",
      browser_version: "143.0.0.0",
      os: "Windows",
      os_version: null,
      type: "desktop",
      model: "Example model",
      ip: null,
      location: null,
    });
    expect(data.last_seen_at).toBeInstanceOf(Date);
    const own = (await list(created.token)).find(
      (item: { id: string }) => item.id === created.id,
    );
    expect(own.device).toEqual(data.client_info);
    expect(own).not.toHaveProperty("token");
    const other = await orchestrator.createAuthenticatedUser();
    expect(JSON.stringify(await list(other.session.token))).not.toContain(
      "Example model",
    );
    const before = data.client_info;
    await fetch(`${webserver.origin}/api/v1/account`, {
      headers: {
        Cookie: `session_id=${created.token}`,
        "User-Agent": "Other client",
      },
    });
    expect((await stored(created.id)).client_info).toEqual(before);
  });
  test("preserves unknown metadata for old sessions and updates only the accessing session's activity", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const other = await orchestrator.createSession(user);
    await database.query({
      text: "UPDATE sessions SET last_seen_at=NULL, client_info=NULL WHERE user_id=$1",
      values: [user.id],
    });
    const sessions = await list(session.token);
    expect(sessions[0]).toMatchObject({ device: null, display_name: null });
    expect(sessions[0].last_seen_at).not.toBeNull();
    expect(sessions[1].last_seen_at).toBeNull();
    const firstActivity = (await stored(session.id)).last_seen_at;
    const expiration = (await stored(session.id)).expires_at;
    await list(session.token);
    expect((await stored(session.id)).last_seen_at).toEqual(firstActivity);
    await database.query({
      text: "UPDATE sessions SET last_seen_at=now()-interval '2 minutes' WHERE id=$1",
      values: [session.id],
    });
    await fetch(`${webserver.origin}/api/v1/account`, {
      headers: { Cookie: `session_id=${session.token}` },
    });
    expect(
      (await stored(session.id)).last_seen_at.getTime(),
    ).toBeGreaterThanOrEqual(firstActivity.getTime());
    expect((await stored(session.id)).expires_at).toEqual(expiration);
    expect((await stored(other.id)).last_seen_at).toBeNull();
  });
  test("activity updates never revive expired or revoked sessions", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const other = await orchestrator.createSession(user);
    await database.query({
      text: "UPDATE sessions SET expires_at=now()-interval '1 minute', last_seen_at=NULL WHERE id=$1",
      values: [session.id],
    });
    await sessionModel.touch(session.id);
    expect((await stored(session.id)).last_seen_at).toBeNull();
    await database.query({
      text: "DELETE FROM sessions WHERE id=$1",
      values: [other.id],
    });
    await sessionModel.touch(other.id);
    expect(await stored(other.id)).toBeUndefined();
  });
  test("renames and clears only the owner's selected session without changing login metadata or expiring sessions", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const other = await orchestrator.createSession(user);
    const before = await stored(other.id);
    const response = await rename(session.token, other.id, {
      display_name: "  Notebook do Ryan  ",
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(await response.json()).toEqual({
      id: other.id,
      display_name: "Notebook do Ryan",
    });
    const after = await stored(other.id);
    expect(after).toEqual({ ...before, display_name: "Notebook do Ryan" });
    expect(
      (await list(session.token)).find(
        (item: { id: string }) => item.id === other.id,
      ).display_name,
    ).toBe("Notebook do Ryan");
    expect(
      (await rename(session.token, other.id, { display_name: " " })).status,
    ).toBe(200);
    expect((await stored(other.id)).display_name).toBeNull();
  });
  test.each([
    null,
    [],
    {},
    { display_name: 123 },
    { display_name: "a".repeat(81) },
    { display_name: "bad\u0000name" },
    { display_name: "x", user_id: randomUUID() },
    { display_name: "x", client_info: {} },
  ])("rejects invalid rename input: %j", async (body) => {
    const { session } = await orchestrator.createAuthenticatedUser();
    expect((await rename(session.token, session.id, body)).status).toBe(400);
    expect((await stored(session.id)).display_name).toBeNull();
  });
  test("requires active authentication and same-site JSON for renaming", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    expect((await rename(undefined, session.id)).status).toBe(403);
    expect((await rename("invalid", session.id)).status).toBe(401);
    for (const headers of [
      { Origin: "https://other.example.com" },
      { "Sec-Fetch-Site": "cross-site" },
    ] as Record<string, string>[])
      expect(
        (await rename(session.token, session.id, undefined, headers)).status,
      ).toBe(403);
    expect(
      (
        await rename(session.token, session.id, undefined, {
          "Content-Type": "text/plain",
        })
      ).status,
    ).toBe(400);
    await database.query({
      text: "UPDATE users SET deactivated_at=now() WHERE id=$1",
      values: [user.id],
    });
    expect((await rename(session.token, session.id)).status).toBe(401);
  });
  test("does not let a user rename foreign, expired or revoked sessions", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const foreign = await orchestrator.createAuthenticatedUser();
    const expired = await orchestrator.createSession(user);
    await database.query({
      text: "UPDATE sessions SET expires_at=now()-interval '1 second' WHERE id=$1",
      values: [expired.id],
    });
    for (const id of [foreign.session.id, expired.id, randomUUID()])
      expect((await rename(session.token, id)).status).toBe(404);
    expect((await stored(foreign.session.id)).display_name).toBeNull();
    expect((await rename(session.token, "invalid-id")).status).toBe(400);
  });
});
