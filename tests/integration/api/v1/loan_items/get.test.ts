import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import loanItem from "models/core/loan-item";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/loan_items", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access this operation", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/loan_items`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:loan_items".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access this operation", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/loan_items`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:loan_items".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("List only valid links by loan and keep exact response fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:loan_items"],
      });
      const item = await orchestrator.createLoanItem();
      const other = await orchestrator.createLoanItem({
        loan_id: item.loan_id,
      });
      await loanItem.invalidate(other.id, "Duplicado", {
        actor_type: "user" as const,
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items?loan_id=${item.loan_id}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([JSON.parse(JSON.stringify(item))]);
    });

    test("Include invalidated links only when requested", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:loan_items"],
      });
      const item = await orchestrator.createLoanItem();
      const invalidated = await loanItem.invalidate(item.id, "Duplicado", {
        actor_type: "user" as const,
        actor_user_id: user.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items?item_id=${item.item_id}&include_voided=true`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([JSON.parse(JSON.stringify(invalidated))]);
    });

    test("Reject repeated query parameters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loan_items"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loan_items?loan_id=bad&loan_id=other`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo loan_id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });
  });
});
