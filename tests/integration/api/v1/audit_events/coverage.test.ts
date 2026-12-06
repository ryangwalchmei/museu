import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import auditEvent from "models/audit-event";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("Audit coverage of administrative mutations", () => {
  describe("Privileged user", () => {
    test("Record agents deletion with authenticated actor and reason", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:agents"],
      });
      const item = await orchestrator.createAnAgent();
      const response = await fetch(
        `${webserver.origin}/api/v1/agents/${item.id}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            reason: "Cadastro duplicado",
            actor_user_id: item.id,
            actor_type: "system",
          }),
        },
      );

      expect(response.status).toBe(204);

      const events = await auditEvent.listAll({
        entity_type: "agents",
        entity_id: item.id,
      });
      expect(events).toHaveLength(2);
      const deletion = events.find((event) => event.action === "soft_delete")!;
      expect(deletion.actor_user_id).toBe(user.id);
      expect(deletion.actor_type).toBe("user");
      expect(deletion.reason).toBe("Cadastro duplicado");
      expect(deletion.request_id).toBe(response.headers.get("x-request-id"));
      expect(deletion.before_data?.deleted_at).toBeNull();
      expect(deletion.after_data?.deleted_at).toEqual(expect.any(String));
      expect(deletion.after_data).not.toHaveProperty("storage_key");
      expect(deletion.after_data).not.toHaveProperty("internal_notes");
    });

    test("Record categories deletion with authenticated actor and reason", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["remove:categories"],
      });
      const item = await orchestrator.createACategory();
      const response = await fetch(
        `${webserver.origin}/api/v1/categories/${item.id}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            reason: "Cadastro duplicado",
            actor_user_id: item.id,
            actor_type: "system",
          }),
        },
      );
      expect(response.status).toBe(204);
      const events = await auditEvent.listAll({
        entity_type: "categories",
        entity_id: item.id,
      });
      expect(events).toHaveLength(2);
      const deletion = events.find((event) => event.action === "soft_delete")!;
      expect(deletion.actor_user_id).toBe(user.id);
      expect(deletion.actor_type).toBe("user");
      expect(deletion.reason).toBe("Cadastro duplicado");
      expect(deletion.request_id).toBe(response.headers.get("x-request-id"));
      expect(deletion.before_data?.deleted_at).toBeNull();
      expect(deletion.after_data?.deleted_at).toEqual(expect.any(String));
      expect(deletion.after_data).not.toHaveProperty("storage_key");
      expect(deletion.after_data).not.toHaveProperty("internal_notes");
    });

    test("Record collections deletion with authenticated actor and reason", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["remove:collections"],
      });
      const item = await orchestrator.createACollection();
      const response = await fetch(
        `${webserver.origin}/api/v1/collections/${item.id}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            reason: "Cadastro duplicado",
            actor_user_id: item.id,
            actor_type: "system",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody.id).toBe(item.id);
      const events = await auditEvent.listAll({
        entity_type: "collections",
        entity_id: item.id,
      });
      expect(events).toHaveLength(2);
      const deletion = events.find((event) => event.action === "soft_delete")!;
      expect(deletion.actor_user_id).toBe(user.id);
      expect(deletion.actor_type).toBe("user");
      expect(deletion.reason).toBe("Cadastro duplicado");
      expect(deletion.request_id).toBe(response.headers.get("x-request-id"));
      expect(deletion.before_data?.deleted_at).toBeNull();
      expect(deletion.after_data?.deleted_at).toEqual(expect.any(String));
      expect(deletion.after_data).not.toHaveProperty("storage_key");
      expect(deletion.after_data).not.toHaveProperty("internal_notes");
    });

    test("Record locations deletion with authenticated actor and reason", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:locations"],
      });
      const item = await orchestrator.createALocation();
      const response = await fetch(
        `${webserver.origin}/api/v1/locations/${item.id}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            reason: "Cadastro duplicado",
            actor_user_id: item.id,
            actor_type: "system",
          }),
        },
      );

      expect(response.status).toBe(204);

      const events = await auditEvent.listAll({
        entity_type: "locations",
        entity_id: item.id,
      });
      expect(events).toHaveLength(2);
      const deletion = events.find((event) => event.action === "soft_delete")!;
      expect(deletion.actor_user_id).toBe(user.id);
      expect(deletion.actor_type).toBe("user");
      expect(deletion.reason).toBe("Cadastro duplicado");
      expect(deletion.request_id).toBe(response.headers.get("x-request-id"));
      expect(deletion.before_data?.deleted_at).toBeNull();
      expect(deletion.after_data?.deleted_at).toEqual(expect.any(String));
      expect(deletion.after_data).not.toHaveProperty("storage_key");
      expect(deletion.after_data).not.toHaveProperty("internal_notes");
    });

    test("Record materials deletion with authenticated actor and reason", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:materials"],
      });
      const item = await orchestrator.createAMaterial();
      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${item.id}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            reason: "Cadastro duplicado",
            actor_user_id: item.id,
            actor_type: "system",
          }),
        },
      );

      expect(response.status).toBe(204);

      const events = await auditEvent.listAll({
        entity_type: "materials",
        entity_id: item.id,
      });
      expect(events).toHaveLength(2);
      const deletion = events.find((event) => event.action === "soft_delete")!;
      expect(deletion.actor_user_id).toBe(user.id);
      expect(deletion.actor_type).toBe("user");
      expect(deletion.reason).toBe("Cadastro duplicado");
      expect(deletion.request_id).toBe(response.headers.get("x-request-id"));
      expect(deletion.before_data?.deleted_at).toBeNull();
      expect(deletion.after_data?.deleted_at).toEqual(expect.any(String));
      expect(deletion.after_data).not.toHaveProperty("storage_key");
      expect(deletion.after_data).not.toHaveProperty("internal_notes");
    });

    test("Record documents deletion with authenticated actor and reason", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:documents"],
      });
      const item = await orchestrator.createDocument();
      const response = await fetch(
        `${webserver.origin}/api/v1/documents/${item.id}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            reason: "Cadastro duplicado",
            actor_user_id: item.id,
            actor_type: "system",
          }),
        },
      );

      expect(response.status).toBe(204);

      const events = await auditEvent.listAll({
        entity_type: "documents",
        entity_id: item.id,
      });
      expect(events).toHaveLength(2);
      const deletion = events.find((event) => event.action === "soft_delete")!;
      expect(deletion.actor_user_id).toBe(user.id);
      expect(deletion.actor_type).toBe("user");
      expect(deletion.reason).toBe("Cadastro duplicado");
      expect(deletion.request_id).toBe(response.headers.get("x-request-id"));
      expect(deletion.before_data?.deleted_at).toBeNull();
      expect(deletion.after_data?.deleted_at).toEqual(expect.any(String));
      expect(deletion.after_data).not.toHaveProperty("storage_key");
      expect(deletion.after_data).not.toHaveProperty("internal_notes");
    });

    test("Record media deletion with authenticated actor and reason", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["delete:media"],
      });
      const item = await orchestrator.createMedia();
      const response = await fetch(
        `${webserver.origin}/api/v1/media/${item.id}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
          body: JSON.stringify({
            reason: "Cadastro duplicado",
            actor_user_id: item.id,
            actor_type: "system",
          }),
        },
      );

      expect(response.status).toBe(204);

      const events = await auditEvent.listAll({
        entity_type: "media",
        entity_id: item.id,
      });
      expect(events).toHaveLength(2);
      const deletion = events.find((event) => event.action === "soft_delete")!;
      expect(deletion.actor_user_id).toBe(user.id);
      expect(deletion.actor_type).toBe("user");
      expect(deletion.reason).toBe("Cadastro duplicado");
      expect(deletion.request_id).toBe(response.headers.get("x-request-id"));
      expect(deletion.before_data?.deleted_at).toBeNull();
      expect(deletion.after_data?.deleted_at).toEqual(expect.any(String));
      expect(deletion.after_data).not.toHaveProperty("storage_key");
      expect(deletion.after_data).not.toHaveProperty("internal_notes");
    });

    test("Reject deletion without a reason and preserve the record", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:materials"],
      });
      const item = await orchestrator.createAMaterial();
      const response = await fetch(
        `${webserver.origin}/api/v1/materials/${item.id}`,
        {
          method: "DELETE",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Justificativa obrigatória.",
        action: "Informe o motivo da operação.",
        status_code: 400,
      });
      const events = await auditEvent.listAll({ entity_id: item.id });
      expect(events).toHaveLength(1);
      expect(events[0].action).toBe("create");
    });
  });
});
