import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});
describe("Anonymous user", () => {
  test("Cannot resend invitations", async () => {
    const response = await fetch(
      `${webserver.origin}/api/v1/user-invitations/00000000-0000-0000-0000-000000000001/resend`,
      { method: "POST", headers: {} },
    );
    const responseBody = await response.json();
    expect(response.status).toBe(403);
    expect(responseBody).toEqual({
      name: "ForbiddenError",
      message: "Você não possui permissão para executar essa ação",
      action: 'Verifique se seu usuário possui a feature "create:user".',
      status_code: 403,
    });
  });
});
describe("Default user", () => {
  test("Cannot resend invitations", async () => {
    const { session } = await orchestrator.createAuthenticatedUser();
    const response = await fetch(
      `${webserver.origin}/api/v1/user-invitations/00000000-0000-0000-0000-000000000001/resend`,
      { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
    );
    const responseBody = await response.json();
    expect(response.status).toBe(403);
    expect(responseBody).toEqual({
      name: "ForbiddenError",
      message: "Você não possui permissão para executar essa ação",
      action: 'Verifique se seu usuário possui a feature "create:user".',
      status_code: 403,
    });
  });
});
describe("Privileged user", () => {
  test("resend the invitation and invalidate the previous token", async () => {
    const { invitation, token, actor } =
      await orchestrator.createUserInvitation();
    await database.query({
      text: "UPDATE user_invitations SET last_sent_at = now() - interval '2 minutes' WHERE id = $1",
      values: [invitation.id],
    });
    const response = await fetch(
      `${webserver.origin}/api/v1/user-invitations/${invitation.id}/resend`,
      {
        method: "POST",
        headers: {
          Cookie: `session_id=${actor.session.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ reason: "Convite revisado" }),
      },
    );
    const responseBody = await response.json();
    expect(response.status).toBe(200);
    expect(responseBody).toEqual({
      id: invitation.id,
      email: invitation.email,
      role_id: invitation.role_id,
      additional_features: [],
      excluded_features: [],
      invited_by: invitation.invited_by,
      accepted_at: null,
      accepted_user_id: null,
      created_at: invitation.created_at.toISOString(),
      expires_at: responseBody.expires_at,
      last_sent_at: responseBody.last_sent_at,
      revoked_at: null,
      revoked_by: null,
    });
    const validation = await fetch(
      `${webserver.origin}/api/v1/user-invitations/validate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      },
    );
    const validationBody = await validation.json();
    expect(validation.status).toBe(404);
    expect(validationBody).toEqual({
      name: "NotFoundError",
      message: "Convite inválido ou indisponível.",
      action: "Solicite um novo convite ao administrador.",
      status_code: 404,
    });
    const mail = await orchestrator.getLastEmail();
    const nextToken = mail.text.match(/#token=([a-f0-9]{64})/)[1];
    expect(nextToken).not.toBe(token);
    const nextResponse = await fetch(
      `${webserver.origin}/api/v1/user-invitations/validate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: nextToken }),
      },
    );
    const nextBody = await nextResponse.json();
    expect(nextResponse.status).toBe(200);
    expect(nextBody).toEqual({
      email: invitation.email,
      expires_at: responseBody.expires_at,
    });
  });
});
