import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import { ConflictError, ForbiddenError, ValidationError } from "infra/errors";
import webserver from "infra/webserver";
import userRole from "models/user-role";
import role from "models/role";
import userModel from "models/user";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("User role transactions and effective access", () => {
  test("Assigns the standard role only after activation", async () => {
    const pending = await orchestrator.createUser();
    expect(pending.role_id).toBe(null);
    expect(pending.features).toEqual(["read:activation_token"]);
    const active = await orchestrator.activateUser(pending);
    const standard = (await role.listAll()).find(
      (entry) => entry.code === "standard",
    )!;
    expect(active.role_id).toBe(standard.id);
    expect(active.excluded_features).toEqual([]);
    expect(active.features).toEqual(standard.features);
  });

  test("Preserves exclusions across role switches and later role edits", async () => {
    const { user: actor } = await orchestrator.createAuthenticatedUser({
      features: ["assign:roles", "update:roles", "read:documents"],
    });
    const { user: target } = await orchestrator.createAuthenticatedUser();
    const first = await orchestrator.createRole({
      features: ["read:documents"],
    });
    const second = await orchestrator.createRole();
    const context = {
      actor_type: "user" as const,
      actor_user_id: actor.id,
      reason: "Reorganização",
    };
    await userRole.update(
      target.username,
      { role_id: first.id, excluded_features: ["read:documents"] },
      context,
    );
    const switched = await userRole.update(
      target.username,
      { role_id: second.id },
      context,
    );
    expect(switched.excluded_features).toEqual(["read:documents"]);
    await role.update(second.id, { features: ["read:documents"] }, context);
    expect((await userModel.findOneById(target.id)).features).toEqual([]);
  });

  test("Role edits change existing sessions and record affected users with the same request ID", async () => {
    const { user: actor } = await orchestrator.createAuthenticatedUser({
      features: ["assign:roles", "update:roles", "read:roles"],
    });
    const { user: target, session } =
      await orchestrator.createAuthenticatedUser();
    const assignedRole = await orchestrator.createRole({
      features: ["read:roles"],
    });
    const context = {
      actor_type: "user" as const,
      actor_user_id: actor.id,
      reason: "Consulta revogada",
      request_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    };
    await userRole.update(
      target.username,
      { role_id: assignedRole.id },
      { ...context, request_id: undefined },
    );
    await role.update(assignedRole.id, { features: [] }, context);
    const response = await fetch(`${webserver.origin}/api/v1/roles`, {
      headers: { Cookie: `session_id=${session.token}` },
    });
    const responseBody = await response.json();
    expect(response.status).toBe(403);
    expect(responseBody).toEqual({
      name: "ForbiddenError",
      message: "Você não possui permissão para executar essa ação",
      action: 'Verifique se seu usuário possui a feature "read:roles".',
      status_code: 403,
    });
    const events = await database.query({
      text: "SELECT entity_type, entity_id, before_data->'features' AS before_features, after_data->'features' AS after_features, actor_user_id, reason FROM audit_events WHERE request_id = $1 ORDER BY entity_type;",
      values: [context.request_id],
    });
    expect(events.rows).toEqual([
      {
        entity_type: "roles",
        entity_id: assignedRole.id,
        before_features: ["read:roles"],
        after_features: [],
        actor_user_id: actor.id,
        reason: context.reason,
      },
      {
        entity_type: "users",
        entity_id: target.id,
        before_features: ["read:roles"],
        after_features: [],
        actor_user_id: actor.id,
        reason: context.reason,
      },
    ]);
  });

  test("Cannot bypass a role through the legacy feature setters", async () => {
    const { user: target } = await orchestrator.createAuthenticatedUser();
    await expect(
      userModel.setFeatures(target.id, ["dev"]),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      userModel.addFeatures(target.id, ["dev"]),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(await userModel.findOneById(target.id)).toEqual(target);
  });

  test("Profile updates preserve effective permissions and individual exclusions", async () => {
    const { user: target } = await orchestrator.createAuthenticatedUser();
    const updated = await userModel.update(target.username, {
      phone: "85999999999",
    } as Parameters<typeof userModel.update>[1]);
    expect(updated.features).toEqual(target.features);
    expect(updated.role_id).toBe(target.role_id);
    expect(updated.excluded_features).toEqual([]);
    expect(updated.phone).toBe("85999999999");
  });

  test("Assigning another role never removes a ban", async () => {
    const { user: actor } = await orchestrator.createAuthenticatedUser({
      features: ["assign:roles", "ban:user"],
    });
    const { user: target } = await orchestrator.createAuthenticatedUser();
    const assignedRole = await orchestrator.createRole();
    const context = {
      actor_type: "user" as const,
      actor_user_id: actor.id,
      reason: "Banimento mantido",
    };
    const banned = await userModel.ban(target.username, context);
    const updated = await userRole.update(
      target.username,
      { role_id: assignedRole.id },
      context,
    );
    expect(updated.banned_at).toEqual(banned.banned_at);
    expect(updated.banned_by).toBe(actor.id);
    expect(updated.features).toEqual(["banned"]);
  });

  test("Rejects management of a technical account even when its technical feature is excluded", async () => {
    const { user: developer } = await orchestrator.createAuthenticatedUser({
      features: ["dev", "assign:roles"],
    });
    const { user: administrator } = await orchestrator.createAuthenticatedUser({
      features: ["assign:roles"],
    });
    const { user: target } = await orchestrator.createAuthenticatedUser();
    const technical = await orchestrator.createRole({ features: ["dev"] });
    await userRole.update(
      target.username,
      { role_id: technical.id, excluded_features: ["dev"] },
      {
        actor_type: "user",
        actor_user_id: developer.id,
        reason: "Acesso restrito",
      },
    );
    await expect(
      userRole.update(
        target.username,
        { excluded_features: [] },
        {
          actor_type: "user",
          actor_user_id: administrator.id,
          reason: "Tentativa",
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  test("Rechecks revoked actor permissions inside the transaction", async () => {
    const { user: actor } = await orchestrator.createAuthenticatedUser({
      features: ["assign:roles"],
    });
    const { user: target } = await orchestrator.createAuthenticatedUser();
    await userModel.setFeatures(actor.id, ["read:session"]);
    await expect(
      userRole.update(
        target.username,
        { excluded_features: [] },
        { actor_type: "user", actor_user_id: actor.id, reason: "Tentativa" },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  test("Rolls back the role assignment when auditing fails", async () => {
    const { user: actor } = await orchestrator.createAuthenticatedUser({
      features: ["assign:roles"],
    });
    const { user: target } = await orchestrator.createAuthenticatedUser();
    const assignedRole = await orchestrator.createRole();
    await expect(
      userRole.update(
        target.username,
        { role_id: assignedRole.id },
        {
          actor_type: "user",
          actor_user_id: actor.id,
          reason: "Teste",
          request_id: "invalid",
        },
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(await userModel.findOneById(target.id)).toEqual(target);
  });

  test("Cannot ban a developer account by relying on its excluded dev feature", async () => {
    const { user: developer } = await orchestrator.createAuthenticatedUser({
      features: ["dev", "assign:roles"],
    });
    const { user: administrator } = await orchestrator.createAuthenticatedUser({
      features: ["ban:user"],
    });
    const { user: target } = await orchestrator.createAuthenticatedUser();
    const technical = await orchestrator.createRole({ features: ["dev"] });
    await userRole.update(
      target.username,
      { role_id: technical.id, excluded_features: ["dev"] },
      {
        actor_type: "user",
        actor_user_id: developer.id,
        reason: "Acesso restrito",
      },
    );
    await expect(
      userModel.ban(target.username, {
        actor_type: "user",
        actor_user_id: administrator.id,
        reason: "Tentativa",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect((await userModel.findOneById(target.id)).banned_at).toBe(null);
  });

  test("Serializes concurrent demotions so the last access manager remains", async () => {
    const features = ["dev", "assign:roles", "read:roles", "update:roles"];
    const { user: first } = await orchestrator.createAuthenticatedUser({
      features,
    });
    const { user: second } = await orchestrator.createAuthenticatedUser({
      features,
    });
    const assignedRole = await orchestrator.createRole();
    const outcomes = await Promise.allSettled([
      userRole.update(
        first.username,
        { role_id: assignedRole.id },
        { actor_type: "user", actor_user_id: first.id, reason: "Saída" },
      ),
      userRole.update(
        second.username,
        { role_id: assignedRole.id },
        { actor_type: "user", actor_user_id: second.id, reason: "Saída" },
      ),
    ]);
    expect(
      outcomes.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const rejected = outcomes.find(
      (result) => result.status === "rejected",
    ) as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(ConflictError);
    const remaining = await database.query(
      "SELECT id FROM users WHERE effective_user_features(users) @> ARRAY['dev','assign:roles','read:roles','update:roles'];",
    );
    expect(remaining.rows).toHaveLength(1);
  });
});
