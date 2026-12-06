import { afterEach, describe, expect, jest, test } from "@jest/globals";
import database from "infra/database";
import auditEvent from "models/audit-event";
import { NotFoundError } from "infra/errors";
import collection from "models/core/collection";
import type { User } from "models/user/types";

const id = "16a1039f-6916-4ad8-9dcf-867348126054";
const actor = { id: "1cb36663-f249-48d2-8c38-6d54a3e3d809" } as User;
afterEach(() => {
  jest.restoreAllMocks();
});

describe("Collection removal", () => {
  test("rejects malformed identifiers before querying", async () => {
    const query = jest.spyOn(database, "query");
    await expect(
      collection.softDelete("invalid", actor),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(query).not.toHaveBeenCalled();
  });
  test("returns not found when missing or already removed", async () => {
    jest
      .spyOn(auditEvent, "runMutation")
      .mockResolvedValue({ rows: [], rowCount: 0 } as never);
    await expect(collection.softDelete(id, actor)).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
  test("returns the removal record and binds the authenticated actor", async () => {
    const removed = {
      id,
      name: "Memórias",
      is_active: false,
      deleted_by: actor.id,
      deleted_at: new Date(),
    };
    const query = jest
      .spyOn(auditEvent, "runMutation")
      .mockResolvedValue({ rows: [removed], rowCount: 1 } as never);
    await expect(collection.softDelete(id, actor)).resolves.toEqual(removed);
    expect(query).toHaveBeenCalledWith(
      "collections",
      "soft_delete",
      expect.any(Object),
      expect.objectContaining({ values: [id, actor.id] }),
      id,
    );
  });
});
