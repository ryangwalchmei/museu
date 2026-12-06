import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("Audit filters", () => {
  describe("Privileged user", () => {
    test("Search by current username and include the complete final day in Fortaleza", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const result = await database.query({
        text: `INSERT INTO audit_events (occurred_at, actor_user_id, actor_type, action, entity_type, entity_id)
          SELECT time, $1, 'user', 'update', 'users', $1 FROM unnest($2::timestamptz[]) AS time RETURNING id`,
        values: [
          user.id,
          [
            "2026-12-05T02:59:59.999Z",
            "2026-12-05T03:00:00Z",
            "2026-12-06T02:59:59.999Z",
            "2026-12-06T03:00:00Z",
          ],
        ],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events?actor_username=${encodeURIComponent(user.username.toUpperCase())}&start_date=2026-12-05&end_date=2026-12-05`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody.map((event: { id: string }) => event.id)).toEqual([
        result.rows[2].id,
        result.rows[1].id,
      ]);
      expect(responseBody[0].actor_username).toBe(user.username);
    });

    test("Reject an impossible calendar date", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events?start_date=2026-02-30`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O filtro start_date é inválido.",
        action: "Informe uma data válida no formato AAAA-MM-DD.",
        status_code: 400,
      });
    });

    test("Reject an inverted date range", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events?start_date=2026-12-06&end_date=2026-12-05`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Período inválido.",
        action: "A data inicial deve ser anterior ou igual à data final.",
        status_code: 400,
      });
    });

    test("Reject a repeated username filter", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:audit_events"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/audit_events?actor_username=a&actor_username=b`,
        {
          method: "GET",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O filtro actor_username é inválido.",
        action: "Informe um texto não vazio para o filtro.",
        status_code: 400,
      });
    });
  });
});
