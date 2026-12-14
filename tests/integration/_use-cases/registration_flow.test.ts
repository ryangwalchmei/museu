import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import user from "models/user";
import password from "models/password";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  await orchestrator.deleteAllEmails();
});

describe("Use case: Registration by invitation", () => {
  test("Complete registration from the email and log in with the assigned role", async () => {
    const { token, invitation, role } =
      await orchestrator.createUserInvitation();
    const validationResponse = await fetch(
      `${webserver.origin}/api/v1/user-invitations/validate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      },
    );
    const validationBody = await validationResponse.json();
    expect(validationResponse.status).toBe(200);
    expect(validationBody).toEqual({
      email: invitation.email,
      expires_at: invitation.expires_at.toISOString(),
    });

    const response = await fetch(
      `${webserver.origin}/api/v1/user-invitations/accept`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: "session_id=expired",
        },
        body: JSON.stringify({
          token,
          username: "invited_user",
          password: "my-password",
          cpf: orchestrator.cpf.generate(false),
          address: "Rua do Museu",
          phone: "91999999999",
          email: "attacker@example.com",
          features: ["dev"],
          role_id: "00000000-0000-0000-0000-000000000001",
          banned_at: new Date().toISOString(),
        }),
      },
    );
    const responseBody = await response.json();
    expect(response.status).toBe(201);
    expect(responseBody).toEqual({
      id: responseBody.id,
      username: "invited_user",
    });
    const created = await user.findOneById(responseBody.id);
    expect(created.email).toBe(invitation.email);
    expect(created.role_id).toBe(role.id);
    expect(created.features).toEqual(role.features);
    expect(created.banned_at).toBe(null);
    expect(await password.compare("my-password", created.password)).toBe(true);

    const loginResponse = await fetch(`${webserver.origin}/api/v1/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: invitation.email,
        password: "my-password",
      }),
    });
    const loginBody = await loginResponse.json();
    expect(loginResponse.status).toBe(201);
    expect(loginBody.user_id).toBe(created.id);

    const secondResponse = await fetch(
      `${webserver.origin}/api/v1/user-invitations/accept`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      },
    );
    const secondBody = await secondResponse.json();
    expect(secondResponse.status).toBe(404);
    expect(secondBody).toEqual({
      name: "NotFoundError",
      message: "Convite inválido ou indisponível.",
      action: "Solicite um novo convite ao administrador.",
      status_code: 404,
    });
  });
});
