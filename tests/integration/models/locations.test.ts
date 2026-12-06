import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import location from "models/core/location";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("Location integrity", () => {
  test("Reject a location as its own parent", async () => {
    const created = await orchestrator.createALocation();
    await expect(
      location.update(created.id, { parent_id: created.id }),
    ).rejects.toMatchObject({
      name: "ValidationError",
      message: "Uma localização não pode ser sua própria localização pai.",
    });
  });

  test("Allow building, room, cabinet and shelf hierarchy and reject cycles", async () => {
    const building = await orchestrator.createALocation({
      location_type: "building",
    });
    const room = await orchestrator.createALocation({
      parent_id: building.id,
      location_type: "room",
    });
    const cabinet = await orchestrator.createALocation({
      parent_id: room.id,
      location_type: "cabinet",
    });
    const shelf = await orchestrator.createALocation({
      parent_id: cabinet.id,
      location_type: "shelf",
    });

    await expect(
      location.update(building.id, { parent_id: shelf.id }),
    ).rejects.toMatchObject({
      name: "ValidationError",
      message: "Referência hierárquica circular detectada.",
    });
    expect((await location.findOneById(building.id))?.parent_id).toBeNull();
    expect((await location.findOneById(shelf.id))?.parent_id).toBe(cabinet.id);
  });

  test("Reject deletion with an active child", async () => {
    const { user } = await orchestrator.createAuthenticatedUser();
    const parent = await orchestrator.createALocation();
    await orchestrator.createALocation({ parent_id: parent.id });

    await expect(
      location.softDelete(parent.id, user.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      }),
    ).rejects.toMatchObject({
      name: "ConflictError",
      message: "A localização possui sublocais ativos.",
    });
    expect((await location.findOneById(parent.id))?.deleted_at).toBeNull();
  });

  test("Reject deletion with an active descendant below an inactive child", async () => {
    const { user } = await orchestrator.createAuthenticatedUser();
    const parent = await orchestrator.createALocation();
    const child = await orchestrator.createALocation({ parent_id: parent.id });
    await orchestrator.createALocation({ parent_id: child.id });
    await location.update(child.id, { is_active: false });

    await expect(
      location.softDelete(parent.id, user.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      }),
    ).rejects.toMatchObject({
      name: "ConflictError",
    });
  });

  test("Allow deletion with inactive children and preserve records and references", async () => {
    const { user } = await orchestrator.createAuthenticatedUser();
    const parent = await orchestrator.createALocation();
    const child = await orchestrator.createALocation({
      parent_id: parent.id,
      is_active: false,
    });

    await location.softDelete(parent.id, user.id, {
      actor_type: "system",
      reason: "Exclusão de teste",
    });

    const result = await database.query({
      text: "SELECT * FROM locations WHERE id = $1",
      values: [parent.id],
    });
    expect(result.rows[0]).toMatchObject({
      id: parent.id,
      is_active: false,
      deleted_at: expect.any(Date),
      deleted_by: user.id,
    });
    expect(await location.findOneById(parent.id)).toBeUndefined();
    expect((await location.findOneById(child.id))?.parent_id).toBe(parent.id);
  });

  test("Allow deletion with an already deleted child", async () => {
    const { user } = await orchestrator.createAuthenticatedUser();
    const parent = await orchestrator.createALocation();
    const child = await orchestrator.createALocation({ parent_id: parent.id });
    await location.softDelete(child.id, user.id, {
      actor_type: "system",
      reason: "Exclusão de teste",
    });
    await expect(
      location.softDelete(parent.id, user.id, {
        actor_type: "system",
        reason: "Exclusão de teste",
      }),
    ).resolves.toMatchObject({
      id: parent.id,
      deleted_by: user.id,
    });
  });
});
