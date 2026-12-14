import { beforeAll, expect, test, jest } from "@jest/globals";
import database from "infra/database";
import email from "infra/email";
import invitation from "models/user-invitation";
import user from "models/user";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  await orchestrator.deleteAllEmails();
});

test("Reject expired invitations", async () => {
  const fixture = await orchestrator.createUserInvitation();
  await database.query({
    text: "UPDATE user_invitations SET expires_at = now() - interval '1 second' WHERE id = $1",
    values: [fixture.invitation.id],
  });
  await expect(invitation.validate(fixture.token)).rejects.toThrow(
    "Convite inválido ou indisponível.",
  );
});

test("Reject invitations after the inviter loses assignment permission", async () => {
  const fixture = await orchestrator.createUserInvitation();
  await user.setFeatures(fixture.actor.user.id, ["create:user"]);
  await expect(invitation.validate(fixture.token)).rejects.toThrow(
    "Convite inválido ou indisponível.",
  );
});

test("Reject invitations after the inviter is banned", async () => {
  const fixture = await orchestrator.createUserInvitation();
  await database.query({
    text: "UPDATE users SET banned_at = now() WHERE id = $1",
    values: [fixture.actor.user.id],
  });
  await expect(invitation.validate(fixture.token)).rejects.toThrow(
    "Convite inválido ou indisponível.",
  );
});

test("Reject invitations when the assigned role changes", async () => {
  const fixture = await orchestrator.createUserInvitation();
  await database.query({
    text: "UPDATE roles SET features = ARRAY['read:session']::text[] WHERE id = $1",
    values: [fixture.role.id],
  });
  await expect(invitation.validate(fixture.token)).rejects.toThrow(
    "Convite inválido ou indisponível.",
  );
});

test("Reject existing account email even when the case differs", async () => {
  const fixture = await orchestrator.createUserInvitation();
  const existing = await orchestrator.createUser();
  await expect(
    invitation.create(
      { email: existing.email.toUpperCase(), role_id: fixture.role.id },
      { actor_type: "user", actor_user_id: fixture.actor.user.id },
    ),
  ).rejects.toThrow("Já existe um usuário com este e-mail.");
});

test("Reject duplicate pending invitations", async () => {
  const fixture = await orchestrator.createUserInvitation();
  await expect(
    invitation.create(
      { email: fixture.invitation.email, role_id: fixture.role.id },
      { actor_type: "user", actor_user_id: fixture.actor.user.id },
    ),
  ).rejects.toThrow("Já existe um convite pendente para este e-mail.");
});

test("Limit immediate resend attempts", async () => {
  const fixture = await orchestrator.createUserInvitation();
  await expect(
    invitation.resend(fixture.invitation.id, {
      actor_type: "user",
      actor_user_id: fixture.actor.user.id,
    }),
  ).rejects.toThrow("Limite de envio de convites atingido.");
});

test("Limit invalid registration submissions with a valid token", async () => {
  const fixture = await orchestrator.createUserInvitation();
  await database.query({
    text: "UPDATE user_invitations SET attempts = 9 WHERE id = $1",
    values: [fixture.invitation.id],
  });
  await expect(
    invitation.accept({ token: fixture.token } as never),
  ).rejects.toThrow("O username informado é inválido.");
  await expect(
    invitation.accept({ token: fixture.token } as never),
  ).rejects.toThrow("Convite inválido ou indisponível.");
});

test("Invalidate the token if email delivery fails and allow a new invitation", async () => {
  const role = await orchestrator.createRole();
  const actor = await orchestrator.createAuthenticatedUser({
    features: ["create:user", "assign:roles"],
  });
  const context = { actor_type: "user" as const, actor_user_id: actor.user.id };
  const send = jest
    .spyOn(email, "send")
    .mockRejectedValueOnce(new Error("SMTP unavailable"));
  try {
    await expect(
      invitation.create(
        { email: "failed@example.com", role_id: role.id },
        context,
      ),
    ).rejects.toThrow("Não foi possível enviar o convite.");
  } finally {
    send.mockRestore();
  }
  const stored = await database.query(
    "SELECT revoked_at FROM user_invitations WHERE email = 'failed@example.com'",
  );
  expect(stored.rows[0].revoked_at).toBeInstanceOf(Date);
  const next = await invitation.create(
    { email: "failed@example.com", role_id: role.id },
    context,
  );
  expect(next.revoked_at).toBe(null);
});

test("Create one account when an invitation is accepted concurrently", async () => {
  const fixture = await orchestrator.createUserInvitation();
  const input = {
    token: fixture.token,
    username: "concurrent_invitation",
    password: "secret",
    cpf: orchestrator.cpf.generate(false),
    address: "Rua do Museu",
    phone: "",
  };
  const results = await Promise.allSettled([
    invitation.accept(input),
    invitation.accept(input),
  ]);
  expect(
    results.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(1);
  expect(results.filter((result) => result.status === "rejected")).toHaveLength(
    1,
  );
  const stored = await database.query({
    text: "SELECT id FROM users WHERE email = $1",
    values: [fixture.invitation.email],
  });
  expect(stored.rows).toHaveLength(1);
});

test("Roll back the account and invitation acceptance if audit insertion fails", async () => {
  const fixture = await orchestrator.createUserInvitation();
  await database.query(`CREATE FUNCTION reject_invitation_audit() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'Audit unavailable'; END; $$ LANGUAGE plpgsql;
    CREATE TRIGGER reject_invitation_audit BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION reject_invitation_audit();`);
  try {
    await expect(
      invitation.accept({
        token: fixture.token,
        username: "rollback_invitation",
        password: "secret",
        cpf: orchestrator.cpf.generate(false),
        address: "Rua do Museu",
        phone: "",
      }),
    ).rejects.toThrow("Audit unavailable");
  } finally {
    await database.query(
      "DROP TRIGGER reject_invitation_audit ON audit_events; DROP FUNCTION reject_invitation_audit();",
    );
  }
  const stored = await database.query({
    text: "SELECT id FROM users WHERE email = $1",
    values: [fixture.invitation.email],
  });
  expect(stored.rows).toEqual([]);
  expect(await invitation.validate(fixture.token)).toEqual({
    email: fixture.invitation.email,
    expires_at: fixture.invitation.expires_at,
  });
});

test("Limit invitation deliveries per administrator per hour", async () => {
  const fixture = await orchestrator.createUserInvitation();
  await database.query({
    text: `INSERT INTO audit_events (actor_user_id, actor_type, action, entity_type, entity_id)
      SELECT $1, 'user', 'create', 'user_invitations', $2 FROM generate_series(1, 20);`,
    values: [fixture.actor.user.id, fixture.invitation.id],
  });
  await expect(
    invitation.create(
      { email: "limited@example.com", role_id: fixture.role.id },
      { actor_type: "user", actor_user_id: fixture.actor.user.id },
    ),
  ).rejects.toThrow("Limite de envio de convites atingido.");
});

test("Reject acceptance after the inviter loses permission to create users", async () => {
  const fixture = await orchestrator.createUserInvitation();
  await user.setFeatures(fixture.actor.user.id, [
    "assign:roles",
    ...fixture.role.features,
  ]);
  await expect(
    invitation.accept({
      token: fixture.token,
      username: "lost_access",
      password: "secret",
      cpf: orchestrator.cpf.generate(false),
      address: "Rua do Museu",
      phone: "",
    }),
  ).rejects.toThrow("Convite inválido ou indisponível.");
});

test("Do not create an invitation when role permissions exceed the inviter's access", async () => {
  const role = await orchestrator.createRole({
    features: ["delete:documents"],
  });
  const { user } = await orchestrator.createAuthenticatedUser({
    features: ["create:user", "assign:roles"],
  });
  await expect(
    invitation.create(
      { email: "excess@example.com", role_id: role.id },
      { actor_type: "user", actor_user_id: user.id },
    ),
  ).rejects.toThrow("Você não pode gerenciar permissões que não possui.");
  const records = await database.query(
    "SELECT id FROM user_invitations WHERE email = 'excess@example.com'",
  );
  expect(records.rows).toEqual([]);
});

test("Do not accept a revoked invitation", async () => {
  const fixture = await orchestrator.createUserInvitation();
  await invitation.revoke(fixture.invitation.id, {
    actor_type: "user",
    actor_user_id: fixture.actor.user.id,
    reason: "Destinatário incorreto",
  });
  await expect(
    invitation.accept({
      token: fixture.token,
      username: "revoked_user",
      password: "secret",
      cpf: orchestrator.cpf.generate(false),
      address: "Rua do Museu",
      phone: "",
    }),
  ).rejects.toThrow("Convite inválido ou indisponível.");
});
