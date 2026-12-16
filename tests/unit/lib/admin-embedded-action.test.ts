import { afterEach, describe, expect, jest, test } from "@jest/globals";
import {
  verifyAdminSession,
  verifyEmbeddedAdminAction,
} from "lib/admin/client";

const actions = [
  "create:collections",
  "create:categories",
  "create:locations",
  "create:collection_items",
  "create:exhibitions",
  "create:entry_records",
  "create:entry_items",
  "create:roles",
] as const;

function session(features: string[], status = 200) {
  return jest.spyOn(globalThis, "fetch").mockImplementation(
    async () =>
      new Response(JSON.stringify({ username: "catalogador", features }), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
  );
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Embedded administrative actions", () => {
  test.each(actions)(
    "%s does not require access to the related list",
    async (action) => {
      session(["read:documents", action]);
      await expect(
        verifyEmbeddedAdminAction(new AbortController().signal, action),
      ).resolves.toMatchObject({ features: ["read:documents", action] });
      await expect(
        verifyAdminSession(new AbortController().signal, action),
      ).rejects.toMatchObject({ status: 403 });
    },
  );

  test("rechecks revoked creation permission in the current session", async () => {
    session(["read:documents", "read:locations"]);
    await expect(
      verifyEmbeddedAdminAction(
        new AbortController().signal,
        "create:locations",
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  test("rejects a banned account even when it has the creation feature", async () => {
    session(["read:documents", "create:locations", "banned"]);
    await expect(
      verifyEmbeddedAdminAction(
        new AbortController().signal,
        "create:locations",
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  test("does not grant panel access to a session with only a creation feature", async () => {
    session(["create:locations"]);
    await expect(
      verifyEmbeddedAdminAction(
        new AbortController().signal,
        "create:locations",
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  test("reports an expired session before a mutation can start", async () => {
    session([], 401);
    await expect(
      verifyEmbeddedAdminAction(
        new AbortController().signal,
        "create:locations",
      ),
    ).rejects.toMatchObject({ status: 401 });
  });
});
