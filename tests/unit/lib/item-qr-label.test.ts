import { afterEach, describe, expect, jest, test } from "@jest/globals";
import type { GetServerSidePropsContext } from "next";
import { NotFoundError, ServiceError } from "infra/errors";
import webserver from "infra/webserver";
import { getItemQrLabel } from "lib/item-qr-label";
import collectionItem, {
  type CollectionItem,
} from "models/core/collection-item";
import session from "models/session";
import user from "models/user";
import type { User } from "models/user/types";

const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function context(token?: string, itemId = id) {
  return {
    params: { item_id: itemId },
    req: {
      cookies: token ? { session_id: token } : {},
      headers: { host: "attacker.example" },
    },
    res: { setHeader: jest.fn(), statusCode: 200 },
  } as unknown as GetServerSidePropsContext;
}

function authenticated(features: string[]) {
  jest
    .spyOn(session, "findOneValidByToken")
    .mockResolvedValue({ user_id: "user-id" });
  jest
    .spyOn(user, "findOneById")
    .mockResolvedValue({ id: "user-id", username: "equipe", features } as User);
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Item QR label", () => {
  test("requires login before retrieving the item", async () => {
    const findItem = jest.spyOn(collectionItem, "findOneById");
    await expect(getItemQrLabel(context())).resolves.toEqual({
      redirect: { destination: "/auth/login", permanent: false },
    });
    expect(findItem).not.toHaveBeenCalled();
  });

  test.each([
    { features: [] },
    { features: ["read:collection_items:public"] },
    { features: ["create:collection_items"] },
    { features: ["read:collection_items", "banned"] },
  ])("denies features $features", async ({ features }) => {
    authenticated(features);
    const findItem = jest.spyOn(collectionItem, "findOneById");
    const ctx = context("valid");
    const response = await getItemQrLabel(ctx);
    expect(response).toEqual({
      props: {
        allowed: false,
        viewer: { username: "equipe", features },
        label: null,
      },
    });
    expect(ctx.res.statusCode).toBe(403);
    expect(findItem).not.toHaveBeenCalled();
  });

  test("generates a PNG with the configured origin and only label fields", async () => {
    authenticated(["read:collection_items"]);
    jest.spyOn(collectionItem, "findOneById").mockResolvedValue({
      id,
      title: "Recipiente cerâmico",
      record_code: "MF-000001",
      internal_notes: "Private notes",
    } as CollectionItem);
    const ctx = context("valid");
    const result = await getItemQrLabel(ctx);
    expect(result).toEqual({
      props: {
        allowed: true,
        viewer: { username: "equipe", features: ["read:collection_items"] },
        label: {
          id,
          title: "Recipiente cerâmico",
          record_code: "MF-000001",
          url: `${webserver.origin}/q/item/${id}`,
          image: expect.stringMatching(/^data:image\/png;base64,/),
        },
      },
    });
    expect(ctx.res.setHeader).toHaveBeenCalledWith(
      "Cache-Control",
      "private, no-store, max-age=0",
    );
  });

  test("rejects malformed IDs before consulting the item", async () => {
    authenticated(["read:collection_items"]);
    const findItem = jest.spyOn(collectionItem, "findOneById");
    await expect(getItemQrLabel(context("valid", "invalid"))).resolves.toEqual({
      notFound: true,
    });
    expect(findItem).not.toHaveBeenCalled();
  });

  test("does not print a label for an unavailable item", async () => {
    authenticated(["read:collection_items"]);
    jest
      .spyOn(collectionItem, "findOneById")
      .mockRejectedValue(new NotFoundError());
    await expect(getItemQrLabel(context("valid"))).resolves.toEqual({
      notFound: true,
    });
  });

  test("preserves infrastructure errors", async () => {
    authenticated(["read:collection_items"]);
    const failure = new ServiceError();
    jest.spyOn(collectionItem, "findOneById").mockRejectedValue(failure);
    await expect(getItemQrLabel(context("valid"))).rejects.toBe(failure);
  });
});
