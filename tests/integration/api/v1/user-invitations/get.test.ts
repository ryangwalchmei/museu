import { beforeAll, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});
test("Anonymous user cannot list invitations", async () => {
  const response = await fetch(`${webserver.origin}/api/v1/user-invitations`, {
    headers: {},
  });
  const responseBody = await response.json();
  expect(response.status).toBe(403);
  expect(responseBody).toEqual({
    name: "ForbiddenError",
    message: "Você não possui permissão para executar essa ação",
    action: 'Verifique se seu usuário possui a feature "create:user".',
    status_code: 403,
  });
});
test("Default user cannot list invitations", async () => {
  const { session } = await orchestrator.createAuthenticatedUser();
  const response = await fetch(`${webserver.origin}/api/v1/user-invitations`, {
    headers: { Cookie: `session_id=${session.token}` },
  });
  const responseBody = await response.json();
  expect(response.status).toBe(403);
  expect(responseBody).toEqual({
    name: "ForbiddenError",
    message: "Você não possui permissão para executar essa ação",
    action: 'Verifique se seu usuário possui a feature "create:user".',
    status_code: 403,
  });
});
test("Privileged user can list invitations without token hashes", async () => {
  const { actor, invitation } = await orchestrator.createUserInvitation();
  const response = await fetch(`${webserver.origin}/api/v1/user-invitations`, {
    headers: { Cookie: `session_id=${actor.session.token}` },
  });
  const responseBody = await response.json();
  expect(response.status).toBe(200);
  expect(responseBody).toEqual([
    {
      id: invitation.id,
      email: invitation.email,
      role_id: invitation.role_id,
      additional_features: [],
      excluded_features: [],
      invited_by: invitation.invited_by,
      expires_at: invitation.expires_at.toISOString(),
      last_sent_at: invitation.last_sent_at.toISOString(),
      accepted_at: null,
      accepted_user_id: null,
      revoked_at: null,
      revoked_by: null,
      created_at: invitation.created_at.toISOString(),
    },
  ]);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
});

test("Reject invalid pagination", async () => {
  const { session } = await orchestrator.createAuthenticatedUser({
    features: ["create:user", "assign:roles"],
  });
  const response = await fetch(
    `${webserver.origin}/api/v1/user-invitations?limit=101`,
    { headers: { Cookie: `session_id=${session.token}` } },
  );
  const responseBody = await response.json();
  expect(response.status).toBe(400);
  expect(responseBody).toEqual({
    name: "ValidationError",
    message: "Paginação inválida.",
    action: "Informe limit entre 1 e 100 e offset a partir de zero.",
    status_code: 400,
  });
});
