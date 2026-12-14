import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import auditEvent from "models/audit-event";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("Audit of user permission changes", () => {
  describe("Privileged user", () => {
    test("Record granted and removed permissions without personal data or credentials", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["dev", "update:user", "update:user:others"],
      });
      const target = await orchestrator.createUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.username}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ features: ["read:audit_events"] }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody.features).toEqual(["read:audit_events"]);
      const events = await auditEvent.listAll({
        entity_type: "users",
        entity_id: target.id,
      });
      expect(events).toEqual([
        {
          id: expect.any(String),
          occurred_at: expect.any(Date),
          actor_user_id: user.id,
          actor_username: user.username,
          actor_type: "user",
          action: "update",
          entity_type: "users",
          entity_id: target.id,
          before_data: {
            id: target.id,
            username: target.username,
            features: target.features,
            role_id: null,
            excluded_features: [],
            additional_features: [],
            banned_at: null,
            banned_by: null,
          },
          after_data: {
            id: target.id,
            username: target.username,
            features: ["read:audit_events"],
            role_id: null,
            excluded_features: [],
            additional_features: [],
            banned_at: null,
            banned_by: null,
          },
          reason: null,
          request_id: response.headers.get("x-request-id"),
        },
      ]);
    });

    test("Do not record password-only updates in permission history", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:user"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${user.username}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ password: "updated-secret-123" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).not.toHaveProperty("password");
      expect(
        await auditEvent.listAll({
          entity_type: "users",
          entity_id: user.id,
          request_id: response.headers.get("x-request-id")!,
        }),
      ).toEqual([]);
    });
  });
});
