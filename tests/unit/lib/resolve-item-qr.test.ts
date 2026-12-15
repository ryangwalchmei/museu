import { afterEach, describe, expect, jest, test } from "@jest/globals";
import type { GetServerSidePropsContext } from "next";
import { NotFoundError, ServiceError, UnauthorizedError } from "infra/errors";
import { resolveItemQr } from "lib/resolve-item-qr";
import collectionItem from "models/core/collection-item";
import session from "models/session";
import user from "models/user";
import type { User } from "models/user/types";

const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const login = {
  redirect: {
    destination: `/auth/login?retorno=${encodeURIComponent(`/q/item/${id}`)}`,
    permanent: false,
  },
};

function context(token?: string, itemId: unknown = id) {
  return {
    params: { id: itemId },
    req: { cookies: token ? { session_id: token } : {} },
    res: { setHeader: jest.fn(), statusCode: 200 },
  } as unknown as GetServerSidePropsContext;
}

function authenticated(features: string[]) {
  jest.spyOn(session, "findOneValidByToken").mockResolvedValue({
    user_id: "user-id",
  });
  jest.spyOn(user, "findOneById").mockResolvedValue({
    id: "user-id",
    username: "equipe",
    features,
  } as User);
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Permanent item QR link", () => {
  test("sends anonymous visitors to login while retaining the item destination", async () => {
    const findSession = jest.spyOn(session, "findOneValidByToken");
    const findItem = jest.spyOn(collectionItem, "findOneById");
    const ctx = context();

    await expect(resolveItemQr(ctx)).resolves.toEqual(login);
    expect(findSession).not.toHaveBeenCalled();
    expect(findItem).not.toHaveBeenCalled();
    expect(ctx.res.setHeader).toHaveBeenCalledWith(
      "Cache-Control",
      "private, no-store, max-age=0",
    );
  });

  test("clears an invalid session and preserves the destination", async () => {
    jest
      .spyOn(session, "findOneValidByToken")
      .mockRejectedValue(new UnauthorizedError());
    const ctx = context("expired");

    await expect(resolveItemQr(ctx)).resolves.toEqual(login);
    expect(ctx.res.setHeader).toHaveBeenCalledWith(
      "Set-Cookie",
      expect.stringContaining("Max-Age=-1"),
    );
  });

  test.each([
    { features: [] },
    { features: ["read:collection_items:public"] },
    { features: ["create:collection_items"] },
    { features: ["update:collection_items"] },
    { features: ["read:collection_items", "banned"] },
  ])(
    "denies access without internal reading permission: $features",
    async ({ features }) => {
      authenticated(features);
      const findItem = jest.spyOn(collectionItem, "findOneById");
      const ctx = context("valid");

      await expect(resolveItemQr(ctx)).resolves.toEqual({
        props: { statusCode: 403 },
      });
      expect(ctx.res.statusCode).toBe(403);
      expect(findItem).not.toHaveBeenCalled();
    },
  );

  test("redirects a reader to the existing detail page without serializing item data", async () => {
    authenticated(["read:collection_items"]);
    const findItem = jest
      .spyOn(collectionItem, "findOneById")
      .mockResolvedValue({
        id,
        title: "Item de teste",
        internal_notes: "Do not serialize",
      } as Awaited<ReturnType<typeof collectionItem.findOneById>>);

    await expect(
      resolveItemQr(context("valid", id.toUpperCase())),
    ).resolves.toEqual({
      redirect: { destination: `/admin/pecas/${id}`, permanent: false },
    });
    expect(findItem).toHaveBeenCalledWith(id);
  });

  test.each([undefined, [id], "invalid", `${id}\n`])(
    "rejects invalid item IDs: %s",
    async (value) => {
      const findSession = jest.spyOn(session, "findOneValidByToken");
      const ctx = context("valid");
      ctx.params = { id: value as string };

      await expect(resolveItemQr(ctx)).resolves.toEqual({ notFound: true });
      expect(findSession).not.toHaveBeenCalled();
    },
  );

  test("returns not found for an unavailable item", async () => {
    authenticated(["read:collection_items"]);
    jest
      .spyOn(collectionItem, "findOneById")
      .mockRejectedValue(new NotFoundError());

    await expect(resolveItemQr(context("valid"))).resolves.toEqual({
      notFound: true,
    });
  });

  test("does not disguise database failures as missing items", async () => {
    authenticated(["read:collection_items"]);
    const failure = new ServiceError();
    jest.spyOn(collectionItem, "findOneById").mockRejectedValue(failure);

    await expect(resolveItemQr(context("valid"))).rejects.toBe(failure);
  });
});
