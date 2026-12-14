import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import { ForbiddenError, ValidationError } from "infra/errors";
import role from "models/role";
import userModel from "models/user";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("Role transaction and delegation rules", () => {
  test("Rejects unauthenticated model mutations", async () => {
    await expect(
      role.create(
        { name: "Sem responsável", features: [] },
        { actor_type: "system", reason: "Teste" },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  test("Rechecks the actor after its permissions have been revoked", async () => {
    const { user } = await orchestrator.createAuthenticatedUser({
      features: ["create:roles"],
    });
    await userModel.setFeatures(user.id, ["create:session", "read:session"]);
    await expect(
      role.create(
        { name: "Permissão revogada", features: [] },
        { actor_type: "user", actor_user_id: user.id, reason: "Teste" },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  test("Does not allow a banned actor to mutate roles directly", async () => {
    const { user } = await orchestrator.createAuthenticatedUser({
      features: ["create:roles", "banned"],
    });
    await expect(
      role.create(
        { name: "Usuário banido", features: [] },
        { actor_type: "user", actor_user_id: user.id, reason: "Teste" },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  test("Does not allow internal features even when a developer possesses them", async () => {
    const { user } = await orchestrator.createAuthenticatedUser({
      features: ["dev", "create:roles", "read:user:self"],
    });
    for (const feature of [
      "read:activation_token",
      "read:user:self",
      "read:invitation_token",
      "accept:invitation_token",
    ]) {
      await expect(
        role.create(
          { name: "Controle interno", features: [feature] },
          { actor_type: "user", actor_user_id: user.id, reason: "Teste" },
        ),
      ).rejects.toBeInstanceOf(ValidationError);
    }
  });

  test("Allows a developer to delegate technical features they possess", async () => {
    const { user } = await orchestrator.createAuthenticatedUser({
      features: ["dev", "create:roles", "read:migrations"],
    });
    const created = await role.create(
      { name: "Consulta técnica", features: ["read:migrations"] },
      { actor_type: "user", actor_user_id: user.id, reason: "Suporte" },
    );
    expect(created.features).toEqual(["read:migrations"]);
    expect(created.is_system).toBe(false);
  });

  test("Does not grant a developer permissions they do not possess", async () => {
    const { user } = await orchestrator.createAuthenticatedUser({
      features: ["dev", "create:roles"],
    });
    await expect(
      role.create(
        { name: "Delegação indevida", features: ["create:migrations"] },
        { actor_type: "user", actor_user_id: user.id, reason: "Teste" },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  test("Cannot strip technical permissions to take control of a role", async () => {
    const created = await orchestrator.createRole({
      features: ["dev", "read:migrations"],
    });
    const { user } = await orchestrator.createAuthenticatedUser({
      features: ["update:roles", "read:migrations"],
    });
    await expect(
      role.update(
        created.id,
        { features: [] },
        { actor_type: "user", actor_user_id: user.id, reason: "Teste" },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect((await role.findOneById(created.id)).features).toEqual([
      "dev",
      "read:migrations",
    ]);
  });

  test("Rolls back creation and audit together", async () => {
    const { user } = await orchestrator.createAuthenticatedUser({
      features: ["create:roles"],
    });
    await expect(
      role.create(
        { name: "Falha de auditoria", features: [] },
        {
          actor_type: "user",
          actor_user_id: user.id,
          reason: "Teste",
          request_id: "invalid",
        },
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    const rows = await database.query(
      "SELECT id FROM roles WHERE name='Falha de auditoria'",
    );
    expect(rows.rows).toEqual([]);
  });

  test("Rolls back edits when the audit cannot be recorded", async () => {
    const created = await orchestrator.createRole();
    const { user } = await orchestrator.createAuthenticatedUser({
      features: ["update:roles"],
    });
    await expect(
      role.update(
        created.id,
        { name: "Não persistir" },
        {
          actor_type: "user",
          actor_user_id: user.id,
          reason: "Teste",
          request_id: "invalid",
        },
      ),
    ).rejects.toBeInstanceOf(ValidationError);
    expect(await role.findOneById(created.id)).toEqual(created);
    const events = await database.query({
      text: "SELECT id FROM audit_events WHERE entity_type='roles' AND entity_id=$1 AND action='update'",
      values: [created.id],
    });
    expect(events.rows).toEqual([]);
  });

  test("Concurrent partial edits preserve both updates and their audit order", async () => {
    const created = await orchestrator.createRole();
    const { user } = await orchestrator.createAuthenticatedUser({
      features: ["update:roles"],
    });
    await Promise.all([
      role.update(
        created.id,
        { name: "Edição concorrente" },
        { actor_type: "user", actor_user_id: user.id, reason: "Nome" },
      ),
      role.update(
        created.id,
        { description: "Descrição concorrente" },
        { actor_type: "user", actor_user_id: user.id, reason: "Descrição" },
      ),
    ]);
    const current = await role.findOneById(created.id);
    expect(current.name).toBe("Edição concorrente");
    expect(current.description).toBe("Descrição concorrente");
    const events = await database.query({
      text: "SELECT before_data, after_data FROM audit_events WHERE entity_type='roles' AND entity_id=$1 AND action='update' ORDER BY after_data->>'updated_at'",
      values: [created.id],
    });
    expect(events.rows).toHaveLength(2);
    expect(events.rows[1].before_data).toEqual(events.rows[0].after_data);
  });

  test("Concurrent duplicate creation produces one role and one audit event", async () => {
    const { user } = await orchestrator.createAuthenticatedUser({
      features: ["create:roles"],
    });
    const results = await Promise.allSettled([
      role.create(
        { name: "Nome concorrente", features: [] },
        { actor_type: "user", actor_user_id: user.id, reason: "Teste" },
      ),
      role.create(
        { name: "Nome concorrente", features: [] },
        { actor_type: "user", actor_user_id: user.id, reason: "Teste" },
      ),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const rejected = results.find(
      (result) => result.status === "rejected",
    ) as PromiseRejectedResult;
    expect(rejected.reason.toJSON()).toEqual({
      name: "ConflictError",
      message: "Já existe um papel com este nome.",
      action: "Informe um nome diferente para o papel.",
      status_code: 409,
    });
    const events = await database.query(
      "SELECT id FROM audit_events WHERE entity_type='roles' AND after_data->>'name'='Nome concorrente'",
    );
    expect(events.rows).toHaveLength(1);
  });

  test("A developer can edit a system role while preserving its stable identity", async () => {
    const roles = await role.listAll();
    const standard = roles.find((entry) => entry.code === "standard")!;
    const { user } = await orchestrator.createAuthenticatedUser({
      features: ["dev", "update:roles"],
    });
    const updated = await role.update(
      standard.id,
      { description: "Contas ativas" },
      {
        actor_type: "user",
        actor_user_id: user.id,
        reason: "Descrição mais clara",
      },
    );
    expect(updated).toEqual({
      ...standard,
      description: "Contas ativas",
      updated_at: expect.any(Date),
    });
  });

  test("System administrators cannot receive technical permissions even from a developer", async () => {
    const roles = await role.listAll();
    const administrator = roles.find(
      (entry) => entry.code === "administrator",
    )!;
    const { user } = await orchestrator.createAuthenticatedUser({
      features: [...administrator.features, "dev"],
    });
    await expect(
      role.update(
        administrator.id,
        { features: [...administrator.features, "dev"] },
        { actor_type: "user", actor_user_id: user.id, reason: "Teste" },
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  test("Keeps developer role management permissions protected", async () => {
    const roles = await role.listAll();
    const developer = roles.find((entry) => entry.code === "developer")!;
    const { user } = await orchestrator.createAuthenticatedUser({
      features: developer.features,
    });
    await expect(
      role.update(
        developer.id,
        { features: [] },
        { actor_type: "user", actor_user_id: user.id, reason: "Teste" },
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
