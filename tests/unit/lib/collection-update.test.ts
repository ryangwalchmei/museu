import { afterEach, describe, expect, jest, test } from "@jest/globals";
import database from "infra/database";
import auditEvent from "models/audit-event";
import { NotFoundError, ValidationError } from "infra/errors";
import collection, { type CreateCollectionInput } from "models/core/collection";

const id = "16a1039f-6916-4ad8-9dcf-867348126054";
afterEach(() => {
  jest.restoreAllMocks();
});

describe("Collection updates", () => {
  test.each([
    {},
    { name: " \n " },
    { name: null },
    { name: 123 },
    { name: "x".repeat(255) },
    { description: "\t" },
    { description: null },
    { description: [] },
    { description: "x".repeat(1001) },
    { is_active: "false" },
    { is_active: null },
  ])(
    "rejects invalid values before querying the database: %j",
    async (input) => {
      const query = jest.spyOn(database, "query");
      await expect(
        collection.update(id, input as Partial<CreateCollectionInput>),
      ).rejects.toBeInstanceOf(ValidationError);
      expect(query).not.toHaveBeenCalled();
    },
  );

  test("trims supplied text, preserves omitted fields and accepts false", async () => {
    const record = { id, name: "Memórias", is_active: false };
    const query = jest
      .spyOn(auditEvent, "runMutation")
      .mockResolvedValue({ rows: [record], rowCount: 1 } as never);
    await expect(
      collection.update(id, { name: "  Memórias  ", is_active: false }),
    ).resolves.toEqual(record);
    expect(query).toHaveBeenCalledWith(
      "collections",
      "update",
      expect.any(Object),
      expect.objectContaining({ values: [id, "Memórias", undefined, false] }),
      id,
    );
    await collection.update(id, { description: "  História local  " });
    expect(query).toHaveBeenLastCalledWith(
      "collections",
      "update",
      expect.any(Object),
      expect.objectContaining({
        values: [id, undefined, "História local", undefined],
      }),
      id,
    );
  });

  test("returns not found for missing or removed collections", async () => {
    const query = jest
      .spyOn(auditEvent, "runMutation")
      .mockResolvedValue({ rows: [], rowCount: 0 } as never);
    await expect(
      collection.update(id, { name: "Memórias" }),
    ).rejects.toBeInstanceOf(NotFoundError);
    jest
      .spyOn(database, "query")
      .mockResolvedValue({ rows: [], rowCount: 0 } as never);
    await expect(collection.findOneById(id)).rejects.toBeInstanceOf(
      NotFoundError,
    );
    for (const [, , , config] of query.mock.calls) {
      expect(typeof config === "string" ? config : config.text).toContain(
        "deleted_at IS NULL",
      );
    }
  });

  test("rejects malformed identifiers without sending them to PostgreSQL", async () => {
    const query = jest.spyOn(database, "query");
    await expect(
      collection.update("invalid", { name: "Memórias" }),
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(collection.findOneById("invalid")).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(query).not.toHaveBeenCalled();
  });
});
