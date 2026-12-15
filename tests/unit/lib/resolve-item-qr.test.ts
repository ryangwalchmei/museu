import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import type { GetServerSidePropsContext } from "next";
import { NotFoundError, ServiceError, UnauthorizedError } from "infra/errors";
import { resolveItemQr } from "lib/resolve-item-qr";
import collectionItem, {
  type CollectionItem,
} from "models/core/collection-item";
import session from "models/session";
import user from "models/user";
import type { User } from "models/user/types";
import itemMedia from "models/core/item-media";

const id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const publicItem: CollectionItem = {
  id,
  record_code: "MF-000001",
  title: "Recipiente cerâmico",
  collection_id: null,
  category_id: null,
  parent_item_id: null,
  object_name: "Recipiente",
  description: "Descrição pública",
  historical_context: null,
  provenance_summary: null,
  production_start_year: 0,
  production_end_year: null,
  production_date_description: null,
  production_place: null,
  inscriptions: null,
  cataloguing_status: "reviewed",
  accession_status: "accessioned",
  publication_status: "published",
  is_featured: false,
  internal_notes: "Notas restritas",
  is_active: true,
  published_at: new Date(),
  published_by: "publisher-id",
  created_at: new Date(),
  updated_at: new Date(),
  deleted_at: null,
  deleted_by: null,
};
const restricted = {
  props: { statusCode: 403, authenticated: false, returnPath: `/q/item/${id}` },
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

beforeEach(() => {
  jest.spyOn(itemMedia, "listAll").mockResolvedValue([]);
  jest.spyOn(collectionItem, "findOneById").mockResolvedValue({
    ...publicItem,
    publication_status: "draft",
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Permanent item QR link", () => {
  test("offers login for private items while retaining the destination", async () => {
    const findSession = jest.spyOn(session, "findOneValidByToken");
    const findItem = jest.spyOn(collectionItem, "findOneById");
    const ctx = context();

    await expect(resolveItemQr(ctx)).resolves.toEqual(restricted);
    expect(findSession).not.toHaveBeenCalled();
    expect(findItem).toHaveBeenCalledWith(id);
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

    await expect(resolveItemQr(ctx)).resolves.toEqual(restricted);
    expect(ctx.res.setHeader).toHaveBeenCalledWith(
      "Set-Cookie",
      expect.stringContaining("Max-Age=-1"),
    );
  });

  test.each([
    { features: [] },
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
        props: {
          statusCode: 403,
          authenticated: true,
          returnPath: `/q/item/${id}`,
        },
      });
      expect(ctx.res.statusCode).toBe(403);
      expect(findItem).not.toHaveBeenCalled();
    },
  );

  test.each([undefined, "valid"])(
    "shows only public fields to public readers: %s",
    async (token) => {
      if (token) authenticated(["read:collection_items:public"]);
      jest.spyOn(collectionItem, "findOneById").mockResolvedValue(publicItem);
      const ctx = context(token);
      const result = await resolveItemQr(ctx);
      expect(ctx.res.statusCode).toBe(200);
      expect(result).toEqual({
        props: {
          authenticated: !!token,
          media: [],
          shareUrl: `http://localhost:3000/q/item/${id}`,
          item: {
            id,
            record_code: publicItem.record_code,
            title: publicItem.title,
            object_name: publicItem.object_name,
            description: publicItem.description,
            historical_context: null,
            provenance_summary: null,
            production_start_year: 0,
            production_end_year: null,
            production_date_description: null,
            production_place: null,
            inscriptions: null,
          },
        },
      });
      expect(JSON.stringify(result)).not.toContain("Notas restritas");
      expect(ctx.res.setHeader).toHaveBeenCalledWith(
        "Cache-Control",
        "private, no-store, max-age=0",
      );
    },
  );

  test("expired sessions can still open a public item after the cookie is cleared", async () => {
    jest
      .spyOn(session, "findOneValidByToken")
      .mockRejectedValue(new UnauthorizedError());
    jest.spyOn(collectionItem, "findOneById").mockResolvedValue(publicItem);
    const ctx = context("expired");
    expect(await resolveItemQr(ctx)).toMatchObject({
      props: { authenticated: false, item: { id } },
    });
    expect(ctx.res.setHeader).toHaveBeenCalledWith(
      "Set-Cookie",
      expect.stringContaining("Max-Age=-1"),
    );
  });

  test.each([
    { publication_status: "draft" as const, is_active: true },
    { publication_status: "published" as const, is_active: false },
  ])("protects nonpublic items: %o", async (visibility) => {
    jest
      .spyOn(collectionItem, "findOneById")
      .mockResolvedValue({ ...publicItem, ...visibility });
    await expect(resolveItemQr(context())).resolves.toEqual(restricted);
    authenticated(["read:collection_items:public"]);
    const ctx = context("valid");
    await expect(resolveItemQr(ctx)).resolves.toEqual({
      props: {
        statusCode: 403,
        authenticated: true,
        returnPath: `/q/item/${id}`,
      },
    });
    expect(ctx.res.statusCode).toBe(403);
  });

  test("rechecks publication when the same shared link is opened again", async () => {
    jest
      .spyOn(collectionItem, "findOneById")
      .mockResolvedValueOnce(publicItem)
      .mockResolvedValueOnce({ ...publicItem, publication_status: "draft" });
    expect(await resolveItemQr(context())).toHaveProperty("props.item.id", id);
    await expect(resolveItemQr(context())).resolves.toEqual(restricted);
  });

  test("banned public readers cannot use the anonymous fallback", async () => {
    authenticated(["read:collection_items:public", "banned"]);
    const findItem = jest
      .spyOn(collectionItem, "findOneById")
      .mockResolvedValue(publicItem);
    await expect(resolveItemQr(context("valid"))).resolves.toEqual({
      props: {
        statusCode: 403,
        authenticated: true,
        returnPath: `/q/item/${id}`,
      },
    });
    expect(findItem).not.toHaveBeenCalled();
  });

  test("banned_at also blocks access even without the banned feature", async () => {
    authenticated(["read:collection_items"]);
    jest.spyOn(user, "findOneById").mockResolvedValue({
      id: "user-id",
      features: ["read:collection_items"],
      banned_at: new Date(),
    } as User);
    await expect(resolveItemQr(context("valid"))).resolves.toEqual({
      props: {
        statusCode: 403,
        authenticated: true,
        returnPath: `/q/item/${id}`,
      },
    });
  });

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

      await expect(resolveItemQr(ctx)).resolves.toEqual({
        props: { statusCode: 404, authenticated: false, returnPath: null },
      });
      expect(ctx.res.statusCode).toBe(404);
      expect(findSession).not.toHaveBeenCalled();
    },
  );

  test.each([undefined, "valid"])(
    "returns not found for an unavailable or deleted item: %s",
    async (token) => {
      if (token) authenticated(["read:collection_items"]);
      jest
        .spyOn(collectionItem, "findOneById")
        .mockRejectedValue(new NotFoundError());

      const ctx = context(token);
      await expect(resolveItemQr(ctx)).resolves.toEqual({
        props: { statusCode: 404, authenticated: !!token, returnPath: null },
      });
      expect(ctx.res.statusCode).toBe(404);
    },
  );

  test("does not disguise database failures as missing items", async () => {
    authenticated(["read:collection_items"]);
    const failure = new ServiceError();
    jest.spyOn(collectionItem, "findOneById").mockRejectedValue(failure);

    await expect(resolveItemQr(context("valid"))).rejects.toBe(failure);
  });
});
