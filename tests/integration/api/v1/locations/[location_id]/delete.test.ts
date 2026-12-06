import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import { randomUUID } from "node:crypto";
import orchestrator from "tests/orchestrator";

import webserver from "infra/webserver";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

async function deleteLocationRequest(
  locationId: string,
  sessionToken?: string,
) {
  return fetch(`${webserver.origin}/api/v1/locations/${locationId}`, {
    method: "DELETE",
    body: JSON.stringify({ reason: "Exclusão de teste" }),
    headers: {
      "Content-Type": "application/json",
      ...(sessionToken && { Cookie: `session_id=${sessionToken}` }),
    },
  });
}

describe("DELETE /api/v1/locations/:location_id", () => {
  describe("Authorization", () => {
    test("Reject anonymous user", async () => {
      const item = await orchestrator.createALocation();
      {
        const response = await deleteLocationRequest(`${item.id}`, undefined);
        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({
          name: "ForbiddenError",
          message: "Você não possui permissão para executar essa ação",
          action:
            'Verifique se seu usuário possui a feature "delete:locations".',
          status_code: 403,
        });
      }
    });
    test("Reject default user", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const item = await orchestrator.createALocation();
      {
        const response = await deleteLocationRequest(
          `${item.id}`,
          session.token,
        );
        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({
          name: "ForbiddenError",
          message: "Você não possui permissão para executar essa ação",
          action:
            'Verifique se seu usuário possui a feature "delete:locations".',
          status_code: 403,
        });
      }
    });
  });

  describe("Privileged user", () => {
    test.each([true, false])(
      "Soft delete location (active=%s)",
      async (is_active) => {
        const { user, session } = await orchestrator.createAuthenticatedUser({
          features: ["delete:locations"],
        });
        const item = await orchestrator.createALocation({ is_active });
        {
          const response = await deleteLocationRequest(
            `${item.id}`,
            session.token,
          );
          expect(response.status).toBe(204);
          expect(await response.text()).toBe("");
        }
        const deleted = (
          await database.query({
            text: "SELECT * FROM locations WHERE id = $1",
            values: [item.id],
          })
        ).rows[0];
        expect(deleted).toEqual({
          ...item,
          is_active: false,
          deleted_at: expect.any(Date),
          updated_at: expect.any(Date),
          deleted_by: user.id,
        });
        expect(deleted.updated_at).toEqual(deleted.deleted_at);
      },
    );
    test("Reject invalid UUID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:locations"],
      });
      {
        const response = await deleteLocationRequest("INVALID", session.token);
        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({
          name: "ValidationError",
          message: "Identificador da localização é inválido.",
          action: "Informe um identificador válido para a localização.",
          status_code: 400,
        });
      }
    });
    test("Reject missing location", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:locations"],
      });
      {
        const response = await deleteLocationRequest(
          `${randomUUID()}`,
          session.token,
        );
        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({
          name: "NotFoundError",
          message: "Localização não encontrada.",
          action: "Verifique se o identificador da localização está correto.",
          status_code: 404,
        });
      }
    });
    test("Repeated delete preserves audit information", async () => {
      const first = await orchestrator.createAuthenticatedUser({
        features: ["delete:locations"],
      });
      const second = await orchestrator.createAuthenticatedUser({
        features: ["delete:locations"],
      });
      const item = await orchestrator.createALocation();
      {
        const response = await deleteLocationRequest(
          `${item.id}`,
          first.session.token,
        );
        expect(response.status).toBe(204);
        expect(await response.text()).toBe("");
      }
      const deleted = (
        await database.query({
          text: "SELECT * FROM locations WHERE id = $1",
          values: [item.id],
        })
      ).rows[0];
      {
        const response = await deleteLocationRequest(
          `${item.id}`,
          second.session.token,
        );
        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({
          name: "NotFoundError",
          message: "Localização não encontrada.",
          action: "Verifique se o identificador da localização está correto.",
          status_code: 404,
        });
      }
      expect(
        (
          await database.query({
            text: "SELECT * FROM locations WHERE id = $1",
            values: [item.id],
          })
        ).rows[0],
      ).toEqual(deleted);
      expect(deleted.deleted_by).toBe(first.user.id);
    });
    test("Update timestamp on deletion", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:locations"],
      });
      const item = await orchestrator.createALocation();
      const previous = await database.query({
        text: "UPDATE locations SET updated_at = now() - interval '1 day' WHERE id = $1 RETURNING updated_at;",
        values: [item.id],
      });
      {
        const response = await deleteLocationRequest(
          `${item.id}`,
          session.token,
        );
        expect(response.status).toBe(204);
        expect(await response.text()).toBe("");
      }
      expect(
        (
          await database.query({
            text: "SELECT * FROM locations WHERE id = $1",
            values: [item.id],
          })
        ).rows[0].updated_at.getTime(),
      ).toBeGreaterThan(new Date(previous.rows[0].updated_at).getTime());
    });
    test("Block deletion with an active child", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:locations"],
      });
      const parent = await orchestrator.createALocation();
      const child = await orchestrator.createALocation({
        parent_id: parent.id,
      });
      {
        const response = await deleteLocationRequest(
          `${parent.id}`,
          session.token,
        );
        expect(response.status).toBe(409);
        expect(await response.json()).toEqual({
          name: "ConflictError",
          message: "A localização possui sublocais ativos.",
          action:
            "Desative ou transfira os sublocais ativos antes de excluir esta localização.",
          status_code: 409,
        });
      }
      expect(
        (
          await database.query({
            text: "SELECT * FROM locations WHERE id = $1",
            values: [parent.id],
          })
        ).rows[0],
      ).toEqual(parent);
      expect(
        (
          await database.query({
            text: "SELECT * FROM locations WHERE id = $1",
            values: [child.id],
          })
        ).rows[0],
      ).toEqual(child);
    });
    test("Allow deletion with inactive children and preserve their references", async () => {
      const { user, session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:locations"],
      });
      const parent = await orchestrator.createALocation();
      const child = await orchestrator.createALocation({
        parent_id: parent.id,
        is_active: false,
      });

      const response = await deleteLocationRequest(parent.id, session.token);
      expect(response.status).toBe(204);
      expect(await response.text()).toBe("");

      const parentInDatabase = await database.query({
        text: "SELECT * FROM locations WHERE id = $1",
        values: [parent.id],
      });
      const childInDatabase = await database.query({
        text: "SELECT * FROM locations WHERE id = $1",
        values: [child.id],
      });
      expect(parentInDatabase.rows[0]).toMatchObject({
        id: parent.id,
        is_active: false,
        deleted_at: expect.any(Date),
        deleted_by: user.id,
      });
      expect(childInDatabase.rows[0]).toEqual(child);
    });

    test("Delete child without modifying parent and then delete parent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:locations"],
      });
      const parent = await orchestrator.createALocation();
      const child = await orchestrator.createALocation({
        parent_id: parent.id,
      });
      {
        const response = await deleteLocationRequest(
          `${child.id}`,
          session.token,
        );
        expect(response.status).toBe(204);
        expect(await response.text()).toBe("");
      }
      expect(
        (
          await database.query({
            text: "SELECT * FROM locations WHERE id = $1",
            values: [parent.id],
          })
        ).rows[0],
      ).toEqual(parent);
      expect(
        (
          await database.query({
            text: "SELECT * FROM locations WHERE id = $1",
            values: [child.id],
          })
        ).rows[0].parent_id,
      ).toBe(parent.id);
      {
        const response = await deleteLocationRequest(
          `${parent.id}`,
          session.token,
        );
        expect(response.status).toBe(204);
        expect(await response.text()).toBe("");
      }
    });
    test("Block mixed deleted and existing children", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:locations"],
      });
      const parent = await orchestrator.createALocation();
      const child = await orchestrator.createALocation({
        parent_id: parent.id,
      });
      await orchestrator.createALocation({ parent_id: parent.id });
      {
        const response = await deleteLocationRequest(
          `${child.id}`,
          session.token,
        );
        expect(response.status).toBe(204);
        expect(await response.text()).toBe("");
      }
      {
        const response = await deleteLocationRequest(
          `${parent.id}`,
          session.token,
        );
        expect(response.status).toBe(409);
        expect(await response.json()).toEqual({
          name: "ConflictError",
          message: "A localização possui sublocais ativos.",
          action:
            "Desative ou transfira os sublocais ativos antes de excluir esta localização.",
          status_code: 409,
        });
      }
    });
    test("Delete hierarchy from leaves to root", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["delete:locations"],
      });
      const root = await orchestrator.createALocation();
      const child = await orchestrator.createALocation({ parent_id: root.id });
      const leaf = await orchestrator.createALocation({ parent_id: child.id });
      for (const item of [root, child]) {
        const response = await deleteLocationRequest(
          `${item.id}`,
          session.token,
        );
        expect(response.status).toBe(409);
        expect(await response.json()).toEqual({
          name: "ConflictError",
          message: "A localização possui sublocais ativos.",
          action:
            "Desative ou transfira os sublocais ativos antes de excluir esta localização.",
          status_code: 409,
        });
      }
      for (const item of [leaf, child, root]) {
        const response = await deleteLocationRequest(
          `${item.id}`,
          session.token,
        );
        expect(response.status).toBe(204);
        expect(await response.text()).toBe("");
      }
    });
  });
});
