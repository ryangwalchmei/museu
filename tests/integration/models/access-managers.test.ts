import { beforeAll, beforeEach, describe, expect, test } from "@jest/globals";
import { ConflictError } from "infra/errors";
import role from "models/role";
import userRole from "models/user-role";
import userModel from "models/user";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

beforeEach(async () => {
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("Last access manager protection", () => {
  test("Cannot remove the last legacy developer through direct feature changes", async () => {
    const { user } = await orchestrator.createAuthenticatedUser({
      features: ["dev", "update:user", "update:user:others"],
    });
    await expect(
      userModel.setFeatures(user.id, ["create:session", "read:session"]),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(await userModel.findOneById(user.id)).toEqual(user);
  });

  test("Cannot exclude login permission from the last role-based developer", async () => {
    const features = [
      "dev",
      "create:roles",
      "assign:roles",
      "read:roles",
      "update:roles",
      "create:session",
      "read:session",
    ];
    const { user } = await orchestrator.createAuthenticatedUser({ features });
    const context = {
      actor_type: "user" as const,
      actor_user_id: user.id,
      reason: "Ajuste de acesso",
    };
    const assignedRole = await role.create(
      { name: "Gestor técnico", features },
      context,
    );
    await userRole.update(user.username, { role_id: assignedRole.id }, context);
    await expect(
      userRole.update(
        user.username,
        { excluded_features: ["create:session"] },
        context,
      ),
    ).rejects.toBeInstanceOf(ConflictError);
    expect((await userModel.findOneById(user.id)).features).toEqual(features);
  });

  test("Cannot remove access management by editing the last developer's custom role", async () => {
    const features = [
      "dev",
      "create:roles",
      "assign:roles",
      "read:roles",
      "update:roles",
      "create:session",
      "read:session",
    ];
    const { user } = await orchestrator.createAuthenticatedUser({ features });
    const context = {
      actor_type: "user" as const,
      actor_user_id: user.id,
      reason: "Ajuste de acesso",
    };
    const assignedRole = await role.create(
      { name: "Gestor técnico", features },
      context,
    );
    await userRole.update(user.username, { role_id: assignedRole.id }, context);
    await expect(
      role.update(
        assignedRole.id,
        { features: features.filter((feature) => feature !== "assign:roles") },
        context,
      ),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(await role.findOneById(assignedRole.id)).toEqual(assignedRole);
  });
});
