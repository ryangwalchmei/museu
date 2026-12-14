import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("Individual user permissions", () => {
  describe("Privileged user", () => {
    test("Add and remove individual permissions in an existing session", async () => {
      const role = await orchestrator.createRole({
        features: ["create:session", "read:session", "read:user"],
      });
      const target = await orchestrator.createAuthenticatedUser();
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["assign:roles", "read:agents", "read:user"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.user.username}/role`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            role_id: role.id,
            additional_features: ["read:agents"],
            reason: "Consulta individual",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        id: target.user.id,
        username: target.user.username,
        role_id: role.id,
        additional_features: ["read:agents"],
        excluded_features: [],
        features: [
          "create:session",
          "read:session",
          "read:user",
          "read:agents",
        ],
        updated_at: responseBody.updated_at,
      });
      const currentResponse = await fetch(`${webserver.origin}/api/v1/user`, {
        headers: { Cookie: `session_id=${target.session.token}` },
      });
      const currentBody = await currentResponse.json();
      expect(currentResponse.status).toBe(200);
      expect(currentBody.features).toEqual([
        "create:session",
        "read:session",
        "read:user",
        "read:agents",
      ]);
      const removalResponse = await fetch(
        `${webserver.origin}/api/v1/users/${target.user.username}/role`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            excluded_features: ["read:agents"],
            reason: "Suspender consulta individual",
          }),
        },
      );
      const removalBody = await removalResponse.json();
      expect(removalResponse.status).toBe(200);
      expect(removalBody).toEqual({
        ...responseBody,
        excluded_features: ["read:agents"],
        features: ["create:session", "read:session", "read:user"],
        updated_at: removalBody.updated_at,
      });
      const refreshedResponse = await fetch(`${webserver.origin}/api/v1/user`, {
        headers: { Cookie: `session_id=${target.session.token}` },
      });
      const refreshedBody = await refreshedResponse.json();
      expect(refreshedResponse.status).toBe(200);
      expect(refreshedBody.features).toEqual([
        "create:session",
        "read:session",
        "read:user",
      ]);
    });

    test("Do not manage an account with additional permissions above the actor's authority", async () => {
      const role = await orchestrator.createRole();
      const target = await orchestrator.createAuthenticatedUser();
      const owner = await orchestrator.createAuthenticatedUser({
        features: ["assign:roles", "read:agents"],
      });
      const setupResponse = await fetch(
        `${webserver.origin}/api/v1/users/${target.user.username}/role`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${owner.session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            role_id: role.id,
            additional_features: ["read:agents"],
            reason: "Acesso inicial",
          }),
        },
      );
      const setupBody = await setupResponse.json();
      expect(setupResponse.status).toBe(200);
      expect(setupBody.additional_features).toEqual(["read:agents"]);
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["assign:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/users/${target.user.username}/role`,
        {
          method: "PATCH",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            additional_features: [],
            reason: "Tentativa de remover acesso superior",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não pode gerenciar permissões que não possui.",
        action: "Utilize apenas features incluídas nas suas permissões atuais.",
        status_code: 403,
      });
    });
  });
});
