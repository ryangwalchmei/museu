import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import itemMovement from "models/core/item-movement";
import location from "models/core/location";
import document from "models/core/document";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("Item movement integrity", () => {
  test("Serialize concurrent movements and preserve the location chain", async () => {
    const user = await orchestrator.createUser();
    const item = await orchestrator.createCollectionItem();
    const first = await orchestrator.createALocation();
    const second = await orchestrator.createALocation();
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const movements = await Promise.all([
      itemMovement.create(
        {
          item_id: item.id,
          to_location_id: first.id,
          moved_at: "2026-01-01T12:00:00Z",
          reason: "Movimento A",
        },
        context,
      ),
      itemMovement.create(
        {
          item_id: item.id,
          to_location_id: second.id,
          moved_at: "2026-01-01T12:00:00Z",
          reason: "Movimento B",
        },
        context,
      ),
    ]);
    movements.sort((a, b) => a.sequence_number - b.sequence_number);
    expect(movements.map((row) => row.sequence_number)).toEqual([1, 2]);
    expect(movements[0].from_location_id).toBeNull();
    expect(movements[1].from_location_id).toBe(movements[0].to_location_id);
    expect(await itemMovement.findCurrent(item.id)).toEqual(movements[1]);
    const audit = await database.query({
      text: "SELECT action FROM audit_events WHERE entity_type='item_movements' AND entity_id=ANY($1::uuid[])",
      values: [movements.map((row) => row.id)],
    });
    expect(audit.rows).toEqual([{ action: "move" }, { action: "move" }]);
  });

  test("Restore the previous location on invalidation without reusing sequence numbers", async () => {
    const user = await orchestrator.createUser();
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const first = await orchestrator.createItemMovement(
      { moved_at: "2026-01-01T12:00:00Z" },
      user.id,
    );
    const last = await orchestrator.createItemMovement(
      { item_id: first.item_id, moved_at: "2026-01-02T12:00:00Z" },
      user.id,
    );
    await itemMovement.invalidate(last.id, "Registro incorreto", context);
    expect(await itemMovement.findCurrent(first.item_id)).toEqual(first);
    const next = await orchestrator.createItemMovement(
      { item_id: first.item_id, moved_at: "2026-01-03T12:00:00Z" },
      user.id,
    );
    expect(next.sequence_number).toBe(3);
    expect(next.from_location_id).toBe(first.to_location_id);
    expect(
      (await itemMovement.listAll({ item_id: first.item_id })).map(
        (row) => row.id,
      ),
    ).toEqual([next.id, first.id]);
    expect(
      (
        await itemMovement.listAll({
          item_id: first.item_id,
          include_voided: "true",
        })
      ).map((row) => row.id),
    ).toEqual([next.id, last.id, first.id]);
  });

  test("Correct an old movement without changing its valid successors", async () => {
    const user = await orchestrator.createUser();
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const first = await orchestrator.createItemMovement(
      { moved_at: "2026-01-01T12:00:00Z" },
      user.id,
    );
    const last = await orchestrator.createItemMovement(
      { item_id: first.item_id, moved_at: "2026-01-02T12:00:00Z" },
      user.id,
    );
    const corrected = await itemMovement.supersede(
      first.id,
      { reason: "Motivo corrigido" },
      "Correção documental",
      context,
    );
    expect(corrected.sequence_number).toBe(first.sequence_number);
    expect(corrected.supersedes_id).toBe(first.id);
    expect((await itemMovement.findOneById(first.id)).void_reason).toBe(
      "Correção documental",
    );
    expect(await itemMovement.findCurrent(first.item_id)).toEqual(last);
    const audit = await database.query({
      text: "SELECT action,reason FROM audit_events WHERE entity_type='item_movements' AND entity_id=$1",
      values: [corrected.id],
    });
    expect(audit.rows).toEqual([
      { action: "supersede", reason: "Correção documental" },
    ]);
  });

  test("Rollback corrections that break chronology without creating audit events", async () => {
    const user = await orchestrator.createUser();
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const first = await orchestrator.createItemMovement(
      { moved_at: "2026-01-01T12:00:00Z" },
      user.id,
    );
    await orchestrator.createItemMovement(
      { item_id: first.item_id, moved_at: "2026-01-02T12:00:00Z" },
      user.id,
    );
    await expect(
      itemMovement.supersede(
        first.id,
        { moved_at: "2026-01-03T12:00:00Z" },
        "Data incorreta",
        context,
      ),
    ).rejects.toMatchObject({ name: "ValidationError" });
    expect(await itemMovement.findOneById(first.id)).toEqual(first);
    const events = await database.query({
      text: "SELECT action FROM audit_events WHERE entity_type='item_movements' AND entity_id=$1",
      values: [first.id],
    });
    expect(events.rows).toEqual([{ action: "move" }]);
  });

  test("Preserve movement evidence even after invalidation", async () => {
    const user = await orchestrator.createUser();
    const context = {
      actor_type: "user" as const,
      actor_user_id: user.id,
      reason: "Teste de preservação",
    };
    const evidence = await orchestrator.createDocument();
    const movement = await orchestrator.createItemMovement(
      { document_id: evidence.id },
      user.id,
    );
    await itemMovement.invalidate(movement.id, "Registro incorreto", context);
    await expect(
      document.softDelete(evidence.id, user.id, context),
    ).rejects.toMatchObject({
      name: "ValidationError",
      message: "Este documento comprova uma movimentação.",
    });
    expect((await document.findOneById(evidence.id)).deleted_at).toBeNull();
  });

  test("Prevent deleting an occupied location but permit deleting a former location", async () => {
    const user = await orchestrator.createUser();
    const context = {
      actor_type: "user" as const,
      actor_user_id: user.id,
      reason: "Local desativado",
    };
    const first = await orchestrator.createItemMovement(
      { moved_at: "2026-01-01T12:00:00Z" },
      user.id,
    );
    await expect(
      location.softDelete(first.to_location_id, user.id, context),
    ).rejects.toMatchObject({
      name: "ConflictError",
      message: "A localização possui itens do acervo.",
    });
    const last = await orchestrator.createItemMovement(
      { item_id: first.item_id, moved_at: "2026-01-02T12:00:00Z" },
      user.id,
    );
    await location.softDelete(first.to_location_id, user.id, context);
    expect((await itemMovement.findOneById(first.id)).to_location_id).toBe(
      first.to_location_id,
    );
    await expect(
      itemMovement.invalidate(last.id, "Retorno inválido", context),
    ).rejects.toMatchObject({ name: "ValidationError" });
    expect(await itemMovement.findCurrent(first.item_id)).toEqual(last);
  });

  test("Require justification and reject repeated invalidation", async () => {
    const user = await orchestrator.createUser();
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const movement = await orchestrator.createItemMovement({}, user.id);
    await expect(
      itemMovement.invalidate(movement.id, " ", context),
    ).rejects.toMatchObject({ name: "ValidationError" });
    await expect(
      itemMovement.supersede(movement.id, { notes: "Correção" }, " ", context),
    ).rejects.toMatchObject({ name: "ValidationError" });
    await itemMovement.invalidate(movement.id, "Registro incorreto", context);
    await expect(
      itemMovement.invalidate(movement.id, "Registro incorreto", context),
    ).rejects.toMatchObject({ name: "ValidationError" });
    await expect(
      itemMovement.supersede(
        movement.id,
        { notes: "Correção" },
        "Registro incorreto",
        context,
      ),
    ).rejects.toMatchObject({ name: "ValidationError" });
    expect(await itemMovement.findCurrent(movement.item_id)).toBeNull();
  });

  test("Reject an earlier date and invalid linked records", async () => {
    const user = await orchestrator.createUser();
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const first = await orchestrator.createItemMovement(
      { moved_at: "2026-01-02T12:00:00Z" },
      user.id,
    );
    const destination = await orchestrator.createALocation();
    const input = {
      item_id: first.item_id,
      to_location_id: destination.id,
      moved_at: "2026-01-01T12:00:00Z",
      reason: "Transferência",
    };
    await expect(itemMovement.create(input, context)).rejects.toMatchObject({
      name: "ValidationError",
      message: "O campo moved_at é inválido.",
    });
    input.moved_at = "2026-01-03T12:00:00Z";
    await expect(
      itemMovement.create(
        { ...input, document_id: "00000000-0000-0000-0000-000000000001" },
        context,
      ),
    ).rejects.toMatchObject({
      name: "ValidationError",
      message: "O campo document_id é inválido.",
    });
    await expect(
      itemMovement.create(
        {
          ...input,
          performed_by_agent_id: "00000000-0000-0000-0000-000000000001",
        },
        context,
      ),
    ).rejects.toMatchObject({
      name: "ValidationError",
      message: "O campo performed_by_agent_id é inválido.",
    });
    expect(await itemMovement.findCurrent(first.item_id)).toEqual(first);
  });
  test("Rollback the movement and invalidation if audit recording fails", async () => {
    const user = await orchestrator.createUser();
    const movement = await orchestrator.createItemMovement({}, user.id);
    const context = {
      actor_type: "user" as const,
      actor_user_id: user.id,
      request_id: "invalid",
    };
    await expect(
      itemMovement.supersede(
        movement.id,
        { notes: "Correção" },
        "Motivo da correção",
        context,
      ),
    ).rejects.toMatchObject({ name: "ValidationError" });
    expect(await itemMovement.findOneById(movement.id)).toEqual(movement);
    expect(
      await itemMovement.listAll({
        item_id: movement.item_id,
        include_voided: "true",
      }),
    ).toEqual([movement]);
    const events = await database.query({
      text: "SELECT action FROM audit_events WHERE entity_type='item_movements' AND entity_id=$1",
      values: [movement.id],
    });
    expect(events.rows).toEqual([{ action: "move" }]);
  });

  test("Allow only one concurrent correction of the same movement", async () => {
    const user = await orchestrator.createUser();
    const movement = await orchestrator.createItemMovement({}, user.id);
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const results = await Promise.allSettled([
      itemMovement.supersede(
        movement.id,
        { notes: "Correção A" },
        "Revisão A",
        context,
      ),
      itemMovement.supersede(
        movement.id,
        { notes: "Correção B" },
        "Revisão B",
        context,
      ),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === "rejected"),
    ).toHaveLength(1);
    const history = await itemMovement.listAll({
      item_id: movement.item_id,
      include_voided: "true",
    });
    expect(history).toHaveLength(2);
    expect(history.filter((row) => !row.voided_at)).toHaveLength(1);
    expect(history.filter((row) => !row.voided_at)[0].sequence_number).toBe(
      movement.sequence_number,
    );
  });
});
