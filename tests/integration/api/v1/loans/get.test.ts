import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/loans", () => {
  describe("Anonymous user", () => {
    test("Should not be able to access loans", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:loans".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to access loans", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/loans`, {
        method: "GET",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:loans".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("List complete loans ordered by creation date", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const older = await orchestrator.createLoan();
      const newer = await orchestrator.createLoan({ direction: "incoming" });
      const response = await fetch(`${webserver.origin}/api/v1/loans?limit=2`, {
        method: "GET",
        headers: {
          Cookie: `session_id=${session.token}`,
          "Content-Type": "application/json",
        },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([
        JSON.parse(JSON.stringify(newer)),
        JSON.parse(JSON.stringify(older)),
      ]);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    });

    test("Filter loans by direction, status and purpose with pagination", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const first = await orchestrator.createLoan({
        direction: "incoming",
        purpose: "Pesquisa Amazônia",
      });
      await orchestrator.createLoan({
        direction: "outgoing",
        purpose: "Pesquisa Amazônia",
      });
      await orchestrator.createLoan({
        direction: "incoming",
        purpose: "Pesquisa Amazônia",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans?direction=incoming&status=draft&search=Amaz%C3%B4nia&limit=1&offset=1`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([JSON.parse(JSON.stringify(first))]);
    });

    test("Search by the generated loan number", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const item = await orchestrator.createLoan();
      const response = await fetch(
        `${webserver.origin}/api/v1/loans?search=${item.loan_number}`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([JSON.parse(JSON.stringify(item))]);
    });

    test("Return an empty list when no loan matches", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans?search=absent-${randomUUID()}`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual([]);
    });

    test("Reject invalid direction filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans?direction=other`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo direction é inválido.",
        action: "Informe incoming ou outgoing.",
        status_code: 400,
      });
    });

    test("Reject invalid status filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans?status=published`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo status é inválido.",
        action: "Informe draft, approved, active, closed ou cancelled.",
        status_code: 400,
      });
    });

    test("Reject repeated search filters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans?search=a&search=b`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo search é inválido.",
        action: "Informe um texto de até 100 caracteres.",
        status_code: 400,
      });
    });

    test("Reject a limit above the maximum", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans?limit=101`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo limit é inválido.",
        action: "Informe um inteiro entre 1 e 100.",
        status_code: 400,
      });
    });

    test("Reject negative offsets", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:loans"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/loans?offset=-1`,
        {
          method: "GET",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo offset é inválido.",
        action: "Informe um inteiro entre 0 e 2147483647.",
        status_code: 400,
      });
    });
  });
});
