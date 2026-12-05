import { beforeAll, describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import webserver from "infra/webserver";
import auditEvent from "models/audit-event";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("Audit of authenticated mutations", () => {
  describe("Privileged user", () => {
    test("Use the authenticated actor and server request ID when creating identifiers", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_identifiers"],
      });
      const item = await orchestrator.createCollectionItem();
      const spoofedId = randomUUID();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_identifiers`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
            "X-Request-Id": spoofedId,
          },
          body: JSON.stringify({
            item_id: item.id,
            identifier_type: "Antigo",
            value: "X",
            actor_user_id: spoofedId,
            actor_type: "system",
            request_id: spoofedId,
            password: "never log",
            notes: "private notes",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        identifier_type: "Antigo",
        value: "X",
        issuer_agent_id: null,
        notes: "private notes",
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
      const requestId = response.headers.get("x-request-id")!;
      expect(requestId).not.toBe(spoofedId);
      const events = await auditEvent.listAll({ request_id: requestId });
      expect(events).toEqual([
        {
          id: expect.any(String),
          occurred_at: expect.any(Date),
          actor_user_id: user.id,
          actor_username: user.username,
          actor_type: "user",
          action: "create",
          entity_type: "item_identifiers",
          entity_id: responseBody.id,
          before_data: null,
          after_data: {
            id: responseBody.id,
            item_id: item.id,
            identifier_type: "Antigo",
            value: "X",
            issuer_agent_id: null,
            created_at: responseBody.created_at,
            updated_at: responseBody.updated_at,
            deleted_at: null,
            deleted_by: null,
          },
          reason: null,
          request_id: requestId,
        },
      ]);
    });

    test("Correlate update and publication events without requiring audit read permission", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const item = await orchestrator.createCollectionItem();
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${item.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ publication_status: "published" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        publication_status: "published",
        published_by: user.id,
        published_at: expect.any(String),
        updated_at: expect.any(String),
      });
      const events = await auditEvent.listAll({
        request_id: response.headers.get("x-request-id")!,
      });
      expect(events.map((event) => event.action).sort()).toEqual([
        "publish",
        "update",
      ]);
      for (const event of events) {
        expect(event.actor_user_id).toBe(user.id);
        expect(event.entity_id).toBe(item.id);
        expect(event.before_data?.publication_status).toBe("draft");
        expect(event.after_data?.publication_status).toBe("published");
      }
    });

    test("Record withdrawal from publication", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["update:collection_items"],
      });
      const item = await orchestrator.createCollectionItem(
        { publication_status: "published" },
        user.id,
      );
      const response = await fetch(
        `${webserver.origin}/api/v1/collection_items/${item.id}`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ publication_status: "draft" }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        publication_status: "draft",
        published_by: null,
        published_at: null,
        updated_at: expect.any(String),
      });
      const events = await auditEvent.listAll({
        request_id: response.headers.get("x-request-id")!,
      });
      expect(events.map((event) => event.action).sort()).toEqual([
        "unpublish",
        "update",
      ]);
    });
  });
});
