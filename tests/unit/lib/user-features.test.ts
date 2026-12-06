import { afterEach, describe, expect, jest, test } from "@jest/globals";
import database from "infra/database";
import auditEvent from "models/audit-event";
import authorization from "models/authorization";
import type { User } from "models/user/types";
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
      jest
        .spyOn(database, "query")
        .mockResolvedValue({ rows: [record], rowCount: 1 } as never);
      const query = jest.spyOn(auditEvent, "runMutation").mockResolvedValue({
        rows: [{ ...record, features: expected }],
        rowCount: 1,
      } as never);
      await expect(
        user.update("equipe", { features } as CreateUserInput),
      ).resolves.toHaveProperty("features", expected);
      expect(query).toHaveBeenLastCalledWith(
        "users",
        "update",
        expect.any(Object),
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
        record.id,
      );
    },
  );
  test("keeps existing permissions when updating profile fields", async () => {
    jest
      .spyOn(database, "query")
      .mockResolvedValue({ rows: [record], rowCount: 1 } as never);
    const query = jest
      .spyOn(auditEvent, "runMutation")
      .mockResolvedValue({ rows: [record], rowCount: 1 } as never);
    await user.update("equipe", { notes: "Updated note" } as CreateUserInput);
    expect(query).toHaveBeenLastCalledWith(
      "users",
      "update",
      expect.any(Object),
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
      record.id,
    );
  });
  test("requires dev in addition to user management permissions", () => {
    const admin = [
      "read:user",
      "read:user:others",
      "update:user",
      "update:user:others",
    ];
    expect(canEditUserFeatures(admin)).toBe(false);
    expect(canEditUserFeatures(["dev"])).toBe(false);
    expect(canEditUserFeatures([...admin, "dev"])).toBe(true);
    expect(canAccessAdminFeature(admin, "update:user:others")).toBe(false);
    expect(canAccessAdminFeature([...admin, "dev"], "update:user:others")).toBe(
      true,
    );
    expect(validateFeatures(["dev"])).toEqual(["dev"]);
  });
  test("does not pass feature changes through the input filter without dev", () => {
    const admin = {
      id: "admin-id",
      features: ["update:user", "update:user:others"],
    } as User;
    const input = { features: ["dev"], notes: "Profile edit" };
    expect(
      authorization.filterInput(admin, "update:user", input, record),
    ).toEqual({ notes: "Profile edit" });
    expect(
      authorization.filterInput(
        { ...admin, features: [...admin.features, "dev"] },
        "update:user",
        input,
        record,
      ),
    ).toEqual(input);
  });
});
