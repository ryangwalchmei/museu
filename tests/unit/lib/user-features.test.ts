import { afterEach, describe, expect, jest, test } from "@jest/globals";
import database from "infra/database";
import { ValidationError } from "infra/errors";
import user from "models/user";
import type { CreateUserInput } from "models/user/types";
import validateFeatures from "models/user/validate-features";
import { canEditUserFeatures, canAccessAdminFeature } from "lib/admin/types";

const record = {
  id: "user-id",
  username: "equipe",
  email: "equipe@example.test",
  password: "hash",
  features: ["create:session"],
  cpf: "cpf",
  address: "address",
  phone: null,
  notes: null,
};
afterEach(() => {
  jest.restoreAllMocks();
});

describe("User feature editing", () => {
  test.each([
    null,
    "read:user",
    {},
    [1],
    [null],
    ["unknown:feature"],
    ["READ:USER"],
  ])("rejects malformed or unknown features: %j", async (features) => {
    const query = jest.spyOn(database, "query");
    await expect(
      user.update("equipe", { features } as CreateUserInput),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(query).not.toHaveBeenCalled();
  });
  test("allows an empty list and removes duplicates", () => {
    expect(validateFeatures([])).toEqual([]);
    expect(
      validateFeatures(["read:user", "read:user", "create:session"]),
    ).toEqual(["read:user", "create:session"]);
  });
  test.each([
    { features: ["read:user", "read:user"], expected: ["read:user"] },
    { features: [], expected: [] },
  ])(
    "persists explicitly supplied features: $features",
    async ({ features, expected }) => {
      const query = jest
        .spyOn(database, "query")
        .mockResolvedValueOnce({ rows: [record], rowCount: 1 } as never)
        .mockResolvedValueOnce({
          rows: [{ ...record, features: expected }],
          rowCount: 1,
        } as never);
      await expect(
        user.update("equipe", { features } as CreateUserInput),
      ).resolves.toHaveProperty("features", expected);
      expect(query).toHaveBeenLastCalledWith(
        expect.objectContaining({
          values: [
            record.id,
            record.username,
            record.email,
            record.password,
            record.cpf,
            record.phone,
            record.address,
            record.notes,
            expected,
          ],
        }),
      );
    },
  );
  test("keeps existing permissions when updating profile fields", async () => {
    const query = jest
      .spyOn(database, "query")
      .mockResolvedValue({ rows: [record], rowCount: 1 } as never);
    await user.update("equipe", { notes: "Updated note" } as CreateUserInput);
    expect(query).toHaveBeenLastCalledWith(
      expect.objectContaining({
        values: [
          record.id,
          record.username,
          record.email,
          record.password,
          record.cpf,
          record.phone,
          record.address,
          "Updated note",
          null,
        ],
      }),
    );
  });
  test("requires read and administrative update permissions", () => {
    const read = ["read:user", "read:user:others"];
    expect(canEditUserFeatures(read)).toBe(false);
    expect(canEditUserFeatures([...read, "update:user"])).toBe(false);
    expect(canEditUserFeatures([...read, "update:user:others"])).toBe(false);
    expect(
      canEditUserFeatures([...read, "update:user", "update:user:others"]),
    ).toBe(true);
    expect(canAccessAdminFeature(read, "update:user:others")).toBe(false);
    expect(
      canAccessAdminFeature(
        [...read, "update:user", "update:user:others"],
        "update:user:others",
      ),
    ).toBe(true);
  });
});
