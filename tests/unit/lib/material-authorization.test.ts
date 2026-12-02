import { describe, expect, test } from "@jest/globals";
import authorization from "models/authorization";
import type { User } from "models/user/types";

describe("Material input authorization", () => {
  test.each(["create:materials", "update:materials"])(
    "%s preserves editable fields, null and false, and strips protected fields",
    (feature) => {
      const actor = { id: "actor", features: [feature] } as User;
      expect(
        authorization.filterInput(actor, feature, {
          name: "Madeira",
          description: null,
          reference_uri: null,
          is_active: false,
          id: "forged",
          deleted_at: "2026-12-02",
          deleted_by: "forged",
          created_at: "forged",
          updated_at: "forged",
        }),
      ).toEqual({
        name: "Madeira",
        description: null,
        reference_uri: null,
        is_active: false,
      });
      expect(
        authorization.filterInput(actor, feature, { description: "Descrição" }),
      ).toEqual({ description: "Descrição" });
      expect(
        authorization.filterInput({ ...actor, features: [] }, feature, {
          name: "Madeira",
        }),
      ).toEqual({});
    },
  );
});
