import { afterEach, describe, expect, jest, test } from "@jest/globals";
import type { GetServerSidePropsContext } from "next";
import { ServiceError, UnauthorizedError } from "infra/errors";
import requireAdmin from "lib/require-admin";
import session from "models/session";
import user from "models/user";
import type { User } from "models/user/types";

function context(token?: string) {
  return {
    req: { cookies: token ? { session_id: token } : {} },
    res: { setHeader: jest.fn(), statusCode: 200 },
  } as unknown as GetServerSidePropsContext;
}
function authenticated(features: string[]) {
  jest
    .spyOn(session, "findOneValidByToken")
    .mockResolvedValue({ user_id: "user-id" });
  jest.spyOn(user, "findOneById").mockResolvedValue({
    id: "user-id",
    username: "equipe",
    features,
    password: "secret",
    email: "private@example.test",
  } as User);
}
afterEach(() => {
  jest.restoreAllMocks();
});

describe("Administrative pages", () => {
  test("redirects anonymous visitors before consulting the database", async () => {
    const lookup = jest.spyOn(session, "findOneValidByToken");
    const ctx = context();
    await expect(requireAdmin()(ctx)).resolves.toEqual({
      redirect: { destination: "/auth/login", permanent: false },
    });
    expect(lookup).not.toHaveBeenCalled();
    expect(ctx.res.setHeader).toHaveBeenCalledWith(
      "Cache-Control",
      "private, no-store, max-age=0",
    );
  });
  test("clears invalid sessions", async () => {
    jest
      .spyOn(session, "findOneValidByToken")
      .mockRejectedValue(new UnauthorizedError());
    const ctx = context("expired");
    await expect(requireAdmin()(ctx)).resolves.toHaveProperty(
      "redirect.destination",
      "/auth/login",
    );
    expect(ctx.res.setHeader).toHaveBeenCalledWith(
      "Set-Cookie",
      expect.stringContaining("Max-Age=-1"),
    );
  });
  test.each([
    { features: [] },
    { features: ["read:collections:public"] },
    { features: ["create:collections"] },
  ])("denies insufficient features: $features", async ({ features }) => {
    authenticated(features);
    const ctx = context("valid");
    await expect(requireAdmin()(ctx)).resolves.toHaveProperty(
      "props.allowed",
      false,
    );
    expect(ctx.res.statusCode).toBe(403);
  });
  test("allows read-only access while denying creation and editing routes", async () => {
    authenticated(["read:collections"]);
    await expect(requireAdmin()(context("valid"))).resolves.toHaveProperty(
      "props.allowed",
      true,
    );
    const ctx = context("valid");
    await expect(
      requireAdmin("create:collections")(ctx),
    ).resolves.toHaveProperty("props.allowed", false);
    expect(ctx.res.statusCode).toBe(403);
    const readContext = context("valid");
    await expect(
      requireAdmin("read:collections")(readContext),
    ).resolves.toHaveProperty("props.allowed", true);
    expect(readContext.res.statusCode).toBe(200);
    const editContext = context("valid");
    await expect(
      requireAdmin("update:collections")(editContext),
    ).resolves.toHaveProperty("props.allowed", false);
    expect(editContext.res.statusCode).toBe(403);
  });
  test("allows creation and serializes only the viewer fields", async () => {
    const features = ["read:collections", "create:collections"];
    authenticated(features);
    await expect(
      requireAdmin("create:collections")(context("valid")),
    ).resolves.toEqual({
      props: { allowed: true, viewer: { username: "equipe", features } },
    });
  });
  test("denies editing to creators without the update feature", async () => {
    authenticated(["read:collections", "create:collections"]);
    const ctx = context("valid");
    await expect(
      requireAdmin("update:collections")(ctx),
    ).resolves.toHaveProperty("props.allowed", false);
    expect(ctx.res.statusCode).toBe(403);
  });
  test("allows editors without requiring permission to create", async () => {
    authenticated(["read:collections", "update:collections"]);
    await expect(
      requireAdmin("update:collections")(context("valid")),
    ).resolves.toHaveProperty("props.allowed", true);
  });
  test("allows user management independently of collection management", async () => {
    authenticated(["read:user", "read:user:others"]);
    await expect(
      requireAdmin("read:user:others")(context("valid")),
    ).resolves.toHaveProperty("props.allowed", true);
    const ctx = context("valid");
    await expect(requireAdmin("read:collections")(ctx)).resolves.toHaveProperty(
      "props.allowed",
      false,
    );
    expect(ctx.res.statusCode).toBe(403);
  });
  test("collection managers cannot open the user directory without its permissions", async () => {
    authenticated(["read:collections", "update:collections"]);
    const ctx = context("valid");
    await expect(requireAdmin("read:user:others")(ctx)).resolves.toHaveProperty(
      "props.allowed",
      false,
    );
    expect(ctx.res.statusCode).toBe(403);
  });
  test("does not hide database failures as an authentication redirect", async () => {
    const failure = new ServiceError();
    jest.spyOn(session, "findOneValidByToken").mockRejectedValue(failure);
    await expect(requireAdmin()(context("valid"))).rejects.toBe(failure);
  });
});
