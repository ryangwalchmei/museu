import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  await orchestrator.deleteAllEmails();
});

describe("Individual invitation permissions", () => {
  describe("Privileged user", () => {
    test("Reject additional permissions the actor does not hold", async () => {
      const role = await orchestrator.createRole();
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:user", "assign:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/user-invitations`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: "invalid@example.com",
            role_id: role.id,
            additional_features: ["read:agents"],
            excluded_features: [],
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
    test("Reject exclusions the actor does not hold", async () => {
      const role = await orchestrator.createRole();
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:user", "assign:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/user-invitations`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: "invalid@example.com",
            role_id: role.id,
            additional_features: [],
            excluded_features: ["read:agents"],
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
    test("Reject technical additions from a non-developer", async () => {
      const role = await orchestrator.createRole();
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:user", "assign:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/user-invitations`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: "invalid@example.com",
            role_id: role.id,
            additional_features: ["dev"],
            excluded_features: [],
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Somente desenvolvedores podem gerenciar permissões técnicas.",
        action: "Solicite a alteração a um desenvolvedor autorizado.",
        status_code: 403,
      });
    });
    test("Reject system-control additions", async () => {
      const role = await orchestrator.createRole();
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:user", "assign:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/user-invitations`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: "invalid@example.com",
            role_id: role.id,
            additional_features: ["banned"],
            excluded_features: [],
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Features de controle do sistema não podem integrar papéis.",
        action:
          "Remova as features de banimento, ativação ou controle interno da lista.",
        status_code: 400,
      });
    });
    test("Reject malformed additions", async () => {
      const role = await orchestrator.createRole();
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:user", "assign:roles"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/user-invitations`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: "invalid@example.com",
            role_id: role.id,
            additional_features: null,
            excluded_features: [],
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "As features devem ser uma lista de textos.",
        action: "Envie uma lista com as features disponíveis no sistema.",
        status_code: 400,
      });
    });
    test("Preserve individual permissions across resend and acceptance without changing the role", async () => {
      const role = await orchestrator.createRole({
        features: ["read:collections"],
      });
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: [
          "create:user",
          "assign:roles",
          "read:collections",
          "read:agents",
        ],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/user-invitations`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: "individual@example.com",
            role_id: role.id,
            additional_features: [
              "read:agents",
              "read:agents",
              "read:collections",
            ],
            excluded_features: ["read:collections"],
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: responseBody.id,
        email: "individual@example.com",
        role_id: role.id,
        additional_features: ["read:agents", "read:collections"],
        excluded_features: ["read:collections"],
        invited_by: user.id,
        expires_at: responseBody.expires_at,
        last_sent_at: responseBody.last_sent_at,
        accepted_at: null,
        accepted_user_id: null,
        revoked_at: null,
        revoked_by: null,
        created_at: responseBody.created_at,
      });
      await database.query({
        text: "UPDATE user_invitations SET last_sent_at = now() - interval '2 minutes' WHERE id = $1",
        values: [responseBody.id],
      });
      const resendResponse = await fetch(
        `${webserver.origin}/api/v1/user-invitations/${responseBody.id}/resend`,
        {
          method: "POST",
          headers: { Cookie: `session_id=${session.token}` },
        },
      );
      const resendBody = await resendResponse.json();
      expect(resendResponse.status).toBe(200);
      expect(resendBody).toEqual({
        ...responseBody,
        expires_at: resendBody.expires_at,
        last_sent_at: resendBody.last_sent_at,
      });
      const mail = await orchestrator.getLastEmail();
      const token = mail.text.match(/#token=([a-f0-9]{64})/)[1];
      const acceptResponse = await fetch(
        `${webserver.origin}/api/v1/user-invitations/accept`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            username: "individual_invitee",
            password: "valid-password",
            address: "Rua do Museu",
            cpf: orchestrator.cpf.generate(false),
            additional_features: ["dev"],
            excluded_features: [],
            role_id: "ignored",
          }),
        },
      );
      const acceptBody = await acceptResponse.json();
      expect(acceptResponse.status).toBe(201);
      expect(acceptBody).toEqual({
        id: acceptBody.id,
        username: "individual_invitee",
      });
      const account = await database.query({
        text: "SELECT role_id, additional_features, excluded_features, effective_user_features(users) AS features FROM users WHERE id = $1",
        values: [acceptBody.id],
      });
      expect(account.rows).toEqual([
        {
          role_id: role.id,
          additional_features: ["read:agents", "read:collections"],
          excluded_features: ["read:collections"],
          features: ["read:agents"],
        },
      ]);
      const unchangedRole = await database.query({
        text: "SELECT features FROM roles WHERE id = $1",
        values: [role.id],
      });
      expect(unchangedRole.rows).toEqual([{ features: ["read:collections"] }]);
      const audit = await database.query({
        text: "SELECT after_data FROM audit_events WHERE entity_id = $1 AND action = 'create'",
        values: [responseBody.id],
      });
      expect(audit.rows[0].after_data.additional_features).toEqual([
        "read:agents",
        "read:collections",
      ]);
      expect(audit.rows[0].after_data.excluded_features).toEqual([
        "read:collections",
      ]);
    });

    test("Reject a pending invitation after its inviter loses an additional permission", async () => {
      const role = await orchestrator.createRole();
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:user", "assign:roles", "read:agents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/user-invitations`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: "lost-access@example.com",
            role_id: role.id,
            additional_features: ["read:agents"],
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody.additional_features).toEqual(["read:agents"]);
      const mail = await orchestrator.getLastEmail();
      const token = mail.text.match(/#token=([a-f0-9]{64})/)[1];
      await database.query({
        text: "UPDATE users SET features = array_remove(features, 'read:agents') WHERE id = $1",
        values: [user.id],
      });
      const validationResponse = await fetch(
        `${webserver.origin}/api/v1/user-invitations/validate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token }),
        },
      );
      const validationBody = await validationResponse.json();
      expect(validationResponse.status).toBe(404);
      expect(validationBody).toEqual({
        name: "NotFoundError",
        message: "Convite inválido ou indisponível.",
        action: "Solicite um novo convite ao administrador.",
        status_code: 404,
      });
    });
  });
});
