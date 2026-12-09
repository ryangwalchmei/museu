import { describe, expect, test } from "@jest/globals";
import authorization from "models/authorization";

describe("Loan item authorization", () => {
  test("Create input excludes lifecycle and actor fields", () => {
    const user = { features: ["create:loan_items"] };
    expect(
      authorization.filterInput(user, "create:loan_items", {
        loan_id: "loan",
        item_id: "item",
        agreed_value: "1.00",
        currency: "BRL",
        special_conditions: "Caixa",
        status: "returned",
        created_by: "forged",
        returned_at: "forged",
      }),
    ).toEqual({
      loan_id: "loan",
      item_id: "item",
      agreed_value: "1.00",
      currency: "BRL",
      special_conditions: "Caixa",
    });
  });

  test("Update input cannot move an item into a different loan", () => {
    const user = { features: ["update:loan_items"] };
    expect(
      authorization.filterInput(user, "update:loan_items", {
        loan_id: "loan",
        item_id: "item",
        agreed_value: "1.00",
        currency: "BRL",
        status: "dispatched",
        voided_at: "forged",
      }),
    ).toEqual({ agreed_value: "1.00", currency: "BRL" });
  });

  test("Read feature grants no lifecycle actions", () => {
    const user = { features: ["read:loan_items"] };
    expect(authorization.can(user, "create:loan_items")).toBe(false);
    expect(authorization.can(user, "update:loan_items")).toBe(false);
    expect(authorization.can(user, "cancel:loan_items")).toBe(false);
    expect(authorization.can(user, "void:loan_items")).toBe(false);
    expect(authorization.can(user, "dispatch:loan_items")).toBe(false);
    expect(authorization.can(user, "receive:loan_items")).toBe(false);
    expect(authorization.can(user, "return:loan_items")).toBe(false);
  });
});
