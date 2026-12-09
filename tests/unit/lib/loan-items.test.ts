import { describe, expect, test } from "@jest/globals";
import {
  availableLoanItemActions,
  formatLoanValue,
  loanReadiness,
  type LoanItemView,
} from "lib/admin/loan-items";
import type { LoanView } from "lib/admin/loans";
import { canAccessAdminFeature } from "lib/admin/types";

const loan = {
  status: "active",
  voided_at: null,
  starts_on: "2026-01-01",
  due_on: "2026-12-31",
  agreement_document_id: "agreement",
  insurance_document_id: "insurance",
} as LoanView;
const returned = {
  status: "returned",
  voided_at: null,
  dispatched_at: "2026-01-01T10:00:00Z",
} as LoanItemView;
const planned = {
  status: "planned",
  voided_at: null,
  dispatched_at: null,
} as LoanItemView;

describe("Loan workflow presentation", () => {
  test("Partial returns keep closing unavailable and prevent cancellation", () => {
    expect(loanReadiness(loan, [returned, planned])).toEqual({
      hasItems: true,
      hasDates: true,
      hasAgreement: true,
      hasInsurance: true,
      canClose: false,
      canCancel: false,
    });
  });

  test("A cancelled participant needs no invented return to close", () => {
    expect(
      loanReadiness(loan, [returned, { ...planned, status: "cancelled" }])
        .canClose,
    ).toBe(true);
    expect(loanReadiness(loan, []).canClose).toBe(false);
  });

  test("Invalidated history never enables cancellation after a recorded dispatch", () => {
    const history = { ...returned, voided_at: "2026-01-02T10:00:00Z" };
    expect(loanReadiness(loan, [history, planned]).canCancel).toBe(false);
    expect(
      availableLoanItemActions(loan, history, ["return:loan_items"]),
    ).toEqual([]);
  });

  test("Read-only viewers have no item actions even with an active loan", () => {
    expect(
      availableLoanItemActions(loan, planned, [
        "read:loans",
        "read:loan_items",
      ]),
    ).toEqual([]);
  });

  test("Receiving permission cannot skip dispatch or allow editing approved terms", () => {
    const features = ["receive:loan_items", "update:loan_items"];
    expect(availableLoanItemActions(loan, planned, features)).toEqual([]);
    expect(
      availableLoanItemActions(
        loan,
        { ...planned, status: "dispatched" },
        features,
      ),
    ).toEqual(["receive"]);
    expect(
      availableLoanItemActions(
        { ...loan, status: "closed" },
        { ...planned, status: "dispatched" },
        features,
      ),
    ).toEqual([]);
  });

  test("Money is displayed without rounding large decimal strings", () => {
    expect(formatLoanValue("9999999999999999.99", "BRL")).toBe(
      "BRL 9.999.999.999.999.999,99",
    );
    expect(formatLoanValue("0.00", "USD")).toBe("USD 0,00");
    expect(formatLoanValue(null, null)).toBe("Não informado");
  });

  test("Loan actions require access to the parent panel and their own permission", () => {
    expect(
      canAccessAdminFeature(
        ["read:loans", "read:loan_items"],
        "read:loan_items",
      ),
    ).toBe(true);
    expect(
      canAccessAdminFeature(
        ["read:loans", "read:loan_items"],
        "dispatch:loan_items",
      ),
    ).toBe(false);
    expect(
      canAccessAdminFeature(
        ["read:loans", "dispatch:loan_items"],
        "dispatch:loan_items",
      ),
    ).toBe(true);
    expect(
      canAccessAdminFeature(["dispatch:loan_items"], "dispatch:loan_items"),
    ).toBe(false);
    expect(canAccessAdminFeature(["read:loans"], "approve:loans")).toBe(false);
    expect(
      canAccessAdminFeature(["read:loans", "approve:loans"], "approve:loans"),
    ).toBe(true);
  });
});
