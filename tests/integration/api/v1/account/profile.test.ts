import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import storage from "infra/storage";
import userModel from "models/user";
import orchestrator from "tests/orchestrator";
import sharp from "sharp";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

function request(path = "", token?: string, options: RequestInit = {}) {
  return fetch(`${webserver.origin}/api/v1/account${path}`, {
    ...options,
    headers: {
      ...(token ? { Cookie: `session_id=${token}` } : {}),
      ...options.headers,
    },
  });
}

function patch(token: string, input: unknown) {
  return request("", token, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

describe("Minha conta — perfil privado", () => {
  test("anonymous and expired sessions cannot read or edit an account", async () => {
    expect((await request()).status).toBe(403);
    expect(
      (
        await request("", undefined, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        })
      ).status,
    ).toBe(403);
    expect((await request("", "invalid")).status).toBe(401);
    const response = await fetch(`${webserver.origin}/conta`, {
      redirect: "manual",
    });
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "/auth/login?retorno=%2Fconta",
    );
  });

  test("the account owner can read only their private profile with readable permissions", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const response = await request("", session.token);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(body).toMatchObject({
      id: user.id,
      username: user.username,
      email: user.email,
      status: "active",
    });
    expect(body.permissions).toContainEqual(
      expect.objectContaining({
        code: "read:session",
        name: expect.any(String),
        module: expect.any(String),
      }),
    );
    for (const key of [
      "password",
      "notes",
      "cpf",
      "token",
      "banned_reason",
      "additional_features",
      "excluded_features",
    ])
      expect(body).not.toHaveProperty(key);
    const page = await fetch(`${webserver.origin}/conta`, {
      headers: { Cookie: `session_id=${session.token}` },
    });
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("Minha conta");
  });

  test("default users can edit their own profile without administrative permissions", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const response = await patch(session.token, {
      username: "perfil_atualizado",
      phone: "+55 85 99999-9999",
      address: "Rua das Flores, 123",
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      username: "perfil_atualizado",
      phone: "+55 85 99999-9999",
      address: "Rua das Flores, 123",
    });
    const stored = await userModel.findOneById(user.id);
    expect(stored.email).toBe(user.email);
    expect(stored.password).toBe(user.password);
    expect(stored.features).toEqual(user.features);
    expect(stored.username).toBe("perfil_atualizado");
    const events = await database.query({
      text: "SELECT * FROM audit_events WHERE entity_type='users' AND entity_id=$1 AND actor_user_id=$1",
      values: [user.id],
    });
    expect(events.rowCount).toBe(1);
    expect(JSON.stringify(events.rows)).not.toContain(user.password);
    expect(JSON.stringify(events.rows)).not.toContain("Rua das Flores");
  });

  test("unknown and privileged fields cannot be assigned", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const other = await orchestrator.createAuthenticatedUser();
    for (const input of [
      { id: other.user.id },
      { features: ["dev"] },
      { role_id: other.user.role_id },
      { email: "bypass@example.com" },
      { password: "bypass" },
      { notes: "private" },
      { banned_at: null },
    ]) {
      expect((await patch(session.token, input)).status).toBe(400);
    }
    expect((await userModel.findOneById(user.id)).features).toEqual(
      user.features,
    );
    expect((await userModel.findOneById(other.user.id)).username).toBe(
      other.user.username,
    );
  });

  test("invalid fields, duplicate usernames and unsafe photo URLs are rejected", async () => {
    const { session } = await orchestrator.createAuthenticatedUser();
    const other = await orchestrator.createAuthenticatedUser();
    for (const input of [
      null,
      [],
      {},
      { username: "" },
      { username: "a b" },
      { username: "a".repeat(31) },
      { username: other.user.username },
      { phone: {} },
      { phone: "1".repeat(31) },
      { address: "a".repeat(2001) },
      { avatar_url: "javascript:alert(1)" },
      { avatar_url: "http://example.com/a.png" },
      { avatar_url: "https://user:pass@example.com/a.png" },
    ]) {
      expect((await patch(session.token, input)).status).toBe(400);
    }
  });

  test("the same username and cleared optional fields are accepted", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const response = await patch(session.token, {
      username: user.username,
      phone: null,
      address: null,
      avatar_url: null,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      phone: null,
      address: "",
      avatar_url: null,
    });
  });

  test("cross-site mutations and non-JSON requests are rejected", async () => {
    const { session } = await orchestrator.createAuthenticatedUser();
    expect(
      (
        await request("", session.token, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Origin: "https://example.com",
          },
          body: '{"username":"attack"}',
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await request("", session.token, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "Sec-Fetch-Site": "cross-site",
          },
          body: '{"username":"attack"}',
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await request("", session.token, {
          method: "PATCH",
          headers: { "Content-Type": "text/plain" },
          body: "{}",
        })
      ).status,
    ).toBe(400);
  });

  test("deactivated users cannot retrieve their profile", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    await database.query({
      text: "UPDATE users SET deactivated_at=now() WHERE id=$1",
      values: [user.id],
    });
    expect((await request("", session.token)).status).toBe(401);
  });

  test("photo upload is private, normalized, replaceable and removable", async () => {
    const { user, session } = await orchestrator.createAuthenticatedUser();
    const other = await orchestrator.createAuthenticatedUser();
    const png = await sharp({
      create: { width: 64, height: 80, channels: 3, background: "#294e3d" },
    })
      .png()
      .toBuffer();
    const upload = () => {
      const body = new FormData();
      body.append(
        "file",
        new Blob([new Uint8Array(png)], { type: "image/png" }),
        "perfil.png",
      );
      return request("/avatar", session.token, { method: "POST", body });
    };
    const first = await upload();
    expect(first.status).toBe(200);
    const avatar = (await first.json()).avatar_url as string;
    expect(avatar).toMatch(/^\/api\/v1\/account\/avatar\?version=/);
    const photo = await fetch(`${webserver.origin}${avatar}`, {
      headers: { Cookie: `session_id=${session.token}` },
    });
    expect(photo.headers.get("content-type")).toBe("image/webp");
    expect(photo.headers.get("cache-control")).toContain("no-store");
    expect(
      await sharp(Buffer.from(await photo.arrayBuffer())).metadata(),
    ).toMatchObject({ format: "webp", width: 512, height: 512 });
    expect((await fetch(`${webserver.origin}${avatar}`)).status).toBe(403);
    expect(
      (
        await fetch(`${webserver.origin}${avatar}`, {
          headers: { Cookie: `session_id=${other.session.token}` },
        })
      ).status,
    ).toBe(404);
    // Other profiles must never resolve to the viewer's own photo.
    const targetUrl = `${webserver.origin}${avatar}&user_id=${user.id}`;
    expect(
      (
        await fetch(targetUrl, {
          headers: { Cookie: `session_id=${other.session.token}` },
        })
      ).status,
    ).toBe(403);
    const manager = await orchestrator.createAuthenticatedUser({
      features: ["read:user", "read:user:others"],
    });
    const managedPhoto = await fetch(targetUrl, {
      headers: { Cookie: `session_id=${manager.session.token}` },
    });
    expect(managedPhoto.status).toBe(200);
    expect(managedPhoto.headers.get("cache-control")).toContain("no-store");
    expect(
      await sharp(Buffer.from(await managedPhoto.arrayBuffer())).metadata(),
    ).toMatchObject({ format: "webp", width: 512, height: 512 });
    expect(
      (
        await fetch(
          `${webserver.origin}/api/v1/account/avatar?user_id=${other.user.id}`,
          {
            headers: { Cookie: `session_id=${manager.session.token}` },
          },
        )
      ).status,
    ).toBe(404);
    const oldKey = `avatars/${user.id}/${new URL(avatar, webserver.origin).searchParams.get("version")}.webp`;
    const replacement = await upload();
    expect(replacement.status).toBe(200);
    const replacementUrl = (await replacement.json()).avatar_url;
    expect(replacementUrl).not.toBe(avatar);
    expect(await storage.exists(oldKey)).toBe(false);
    const removed = await request("/avatar", session.token, {
      method: "DELETE",
    });
    expect(removed.status).toBe(200);
    expect((await removed.json()).avatar_url).toBeNull();
    expect((await request("/avatar", session.token)).status).toBe(404);
  });

  test("invalid and multiple uploaded files are rejected", async () => {
    const { session } = await orchestrator.createAuthenticatedUser();
    for (const count of [0, 1, 2]) {
      const body = new FormData();
      for (let index = 0; index < count; index++)
        body.append(
          "file",
          new Blob(["not an image"], { type: "image/png" }),
          "fake.png",
        );
      expect(
        (await request("/avatar", session.token, { method: "POST", body }))
          .status,
      ).toBe(400);
    }
    const body = new FormData();
    body.append(
      "file",
      new Blob([new Uint8Array(5 * 1024 * 1024 + 1)]),
      "large.png",
    );
    expect(
      (await request("/avatar", session.token, { method: "POST", body }))
        .status,
    ).toBe(400);
  });
});
