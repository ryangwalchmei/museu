import { beforeAll, describe, expect, test } from "@jest/globals";
import orchestrator from "tests/orchestrator";
import entryItem from "models/core/entry-item";
import entryRecord from "models/core/entry-record";
import document from "models/core/document";
import database from "infra/database";
import auditEvent from "models/audit-event";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("Entry item integrity", () => {
  test("Concurrent creation keeps only one valid link", async () => {
    const user = await orchestrator.createUser();
    const entry = await orchestrator.createEntryRecord();
    const item = await orchestrator.createCollectionItem();
    const input = { entry_id: entry.id, item_id: item.id };
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const results = await Promise.allSettled([
      entryItem.create(input, context),
      entryItem.create(input, context),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.status === "rejected"),
    ).toHaveLength(1);
    expect(await entryItem.listAll({ entry_id: entry.id })).toHaveLength(1);
  });

  test("Failed replacement rolls back invalidation and audit", async () => {
    const user = await orchestrator.createUser();
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const first = await orchestrator.createEntryItem({}, user.id);
    const second = await orchestrator.createEntryItem(
      { entry_id: first.entry_id },
      user.id,
    );
    await expect(
      entryItem.supersede(
        first.id,
        { entry_id: first.entry_id, item_id: second.item_id },
        "Corrigir vínculo",
        context,
      ),
    ).rejects.toThrow("O campo item_id é inválido.");
    expect((await entryItem.findOneById(first.id)).voided_at).toBe(null);
    expect(await auditEvent.listAll({ entity_id: first.id })).toHaveLength(1);
  });

  test("Invalidated links remain readable and allow a fresh valid association", async () => {
    const user = await orchestrator.createUser();
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const link = await orchestrator.createEntryItem({}, user.id);
    await expect(entryItem.invalidate(link.id, " ", context)).rejects.toThrow(
      "Justificativa obrigatória.",
    );
    await entryItem.invalidate(link.id, "Duplicidade", context);
    expect((await entryItem.findOneById(link.id)).voided_by).toBe(user.id);
    expect(await entryItem.listAll({ entry_id: link.entry_id })).toEqual([]);
    expect(
      await entryItem.listAll({
        entry_id: link.entry_id,
        include_voided: "true",
      }),
    ).toHaveLength(1);
    await expect(
      entryItem.update(link.id, { notes: "Não alterar" }, context),
    ).rejects.toThrow("O campo id é inválido.");
    await orchestrator.createEntryItem(
      { entry_id: link.entry_id, item_id: link.item_id },
      user.id,
    );
    expect(await entryItem.listAll({ entry_id: link.entry_id })).toHaveLength(
      1,
    );
  });

  test("Reject unavailable parents and collection items", async () => {
    const user = await orchestrator.createUser();
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const entry = await orchestrator.createEntryRecord();
    const item = await orchestrator.createCollectionItem();
    await database.query({
      text: "UPDATE collection_items SET is_active = false WHERE id = $1",
      values: [item.id],
    });
    await expect(
      entryItem.create({ entry_id: entry.id, item_id: item.id }, context),
    ).rejects.toThrow("O campo item_id é inválido.");
    await entryRecord.cancel(entry.id, "Não será recebido", context);
    await expect(
      entryItem.create({ entry_id: entry.id, item_id: item.id }, context),
    ).rejects.toThrow("O campo entry_id é inválido.");
  });

  test("Resolve only after reception and do not allow direct accession", async () => {
    const user = await orchestrator.createUser();
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const link = await orchestrator.createEntryItem({}, user.id);
    await expect(
      entryItem.resolve(
        link.id,
        { outcome: "returned", resolved_at: "2026-01-02T12:00:00Z" },
        context,
      ),
    ).rejects.toThrow("O campo entry_id é inválido.");
    await entryRecord.receive(link.entry_id, "2026-01-01T12:00:00Z", context);
    await expect(
      entryItem.resolve(
        link.id,
        {
          outcome: "accessioned" as "returned",
          resolved_at: "2026-01-02T12:00:00Z",
        },
        context,
      ),
    ).rejects.toThrow("O campo outcome é inválido.");
    await expect(
      entryItem.resolve(
        link.id,
        { outcome: "returned", resolved_at: "2025-01-02T12:00:00Z" },
        context,
      ),
    ).rejects.toThrow("O campo resolved_at é inválido.");
    await entryItem.resolve(
      link.id,
      { outcome: "other", resolved_at: "2026-01-02T12:00:00Z" },
      context,
    );
    await expect(
      entryItem.update(link.id, { notes: "Reescrever" }, context),
    ).rejects.toThrow("O campo outcome é inválido.");
    await expect(
      entryItem.invalidate(link.id, "Apagar resolução", context),
    ).rejects.toThrow("O campo outcome é inválido.");
  });

  test("Replacement belongs to the same procedure and starts pending", async () => {
    const user = await orchestrator.createUser();
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const link = await orchestrator.createEntryItem({}, user.id);
    const other = await orchestrator.createEntryRecord();
    await expect(
      entryItem.supersede(
        link.id,
        { entry_id: other.id, item_id: link.item_id },
        "Corrigir",
        context,
      ),
    ).rejects.toThrow("O campo entry_id é inválido.");
    const replacement = await entryItem.supersede(
      link.id,
      { entry_id: link.entry_id, item_id: link.item_id },
      "Corrigir",
      context,
    );
    expect(replacement.outcome).toBe("pending");
    expect(replacement.supersedes_id).toBe(link.id);
    await expect(
      entryItem.supersede(
        link.id,
        { entry_id: link.entry_id, item_id: link.item_id },
        "Repetir",
        context,
      ),
    ).rejects.toThrow("O campo id é inválido.");
  });

  test("Close only a received entry with all valid items resolved", async () => {
    const user = await orchestrator.createUser();
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const entry = await orchestrator.createEntryRecord();
    await expect(entryRecord.close(entry.id, context)).rejects.toThrow(
      "O campo status é inválido.",
    );
    await entryRecord.receive(entry.id, "2026-01-01T12:00:00Z", context);
    await expect(entryRecord.close(entry.id, context)).rejects.toThrow(
      "O campo entry_items é inválido.",
    );
    const link = await orchestrator.createEntryItem(
      { entry_id: entry.id },
      user.id,
    );
    await expect(entryRecord.close(entry.id, context)).rejects.toThrow(
      "O campo entry_items é inválido.",
    );
    const invalid = await orchestrator.createEntryItem(
      { entry_id: entry.id },
      user.id,
    );
    await entryItem.invalidate(invalid.id, "Vínculo indevido", context);
    await entryItem.resolve(
      link.id,
      { outcome: "returned", resolved_at: "2026-01-02T12:00:00Z" },
      context,
    );
    expect((await entryRecord.close(entry.id, context)).status).toBe("closed");
    await expect(
      entryItem.supersede(
        link.id,
        { entry_id: entry.id, item_id: link.item_id },
        "Corrigir",
        context,
      ),
    ).rejects.toThrow("O campo entry_id é inválido.");
    await expect(entryRecord.close(entry.id, context)).rejects.toThrow(
      "O campo status é inválido.",
    );
  });
  test("Preserve historical resolution evidence and allow unrelated document deletion", async () => {
    const user = await orchestrator.createUser();
    const context = {
      actor_type: "user" as const,
      actor_user_id: user.id,
      reason: "Teste",
    };
    const link = await orchestrator.createEntryItem({}, user.id);
    const evidence = await orchestrator.createDocument();
    await entryRecord.receive(link.entry_id, "2026-01-01T12:00:00Z", context);
    await entryItem.resolve(
      link.id,
      {
        outcome: "returned",
        resolved_at: "2026-01-02T12:00:00Z",
        resolution_document_id: evidence.id,
      },
      context,
    );
    await expect(
      document.softDelete(evidence.id, user.id, context),
    ).rejects.toThrow("Este documento comprova um procedimento de entrada.");
    await entryItem.supersede(
      link.id,
      { entry_id: link.entry_id, item_id: link.item_id },
      "Corrigir resolução",
      context,
    );
    await expect(
      document.softDelete(evidence.id, user.id, context),
    ).rejects.toThrow("Este documento comprova um procedimento de entrada.");
    expect((await document.findOneById(evidence.id)).deleted_at).toBe(null);
    expect(await auditEvent.listAll({ entity_id: evidence.id })).toHaveLength(
      1,
    );
    const ordinary = await orchestrator.createDocument();
    expect(
      (await document.softDelete(ordinary.id, user.id, context)).deleted_by,
    ).toBe(user.id);
  });

  test("Protect the receipt of a received entry", async () => {
    const user = await orchestrator.createUser();
    const context = {
      actor_type: "user" as const,
      actor_user_id: user.id,
      reason: "Teste",
    };
    const receipt = await orchestrator.createDocument();
    const entry = await orchestrator.createEntryRecord({
      receipt_document_id: receipt.id,
    });
    await entryRecord.receive(entry.id, "2026-01-01T12:00:00Z", context);
    await expect(
      document.softDelete(receipt.id, user.id, context),
    ).rejects.toThrow("Este documento comprova um procedimento de entrada.");
  });

  test("Failed audit rolls back the link", async () => {
    const user = await orchestrator.createUser();
    const entry = await orchestrator.createEntryRecord();
    const item = await orchestrator.createCollectionItem();
    await expect(
      entryItem.create(
        { entry_id: entry.id, item_id: item.id },
        { actor_type: "user", actor_user_id: user.id, request_id: "invalid" },
      ),
    ).rejects.toThrow();
    expect(await entryItem.listAll({ entry_id: entry.id })).toEqual([]);
  });

  test("Reject invalid dates and missing resolution documents", async () => {
    const user = await orchestrator.createUser();
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const link = await orchestrator.createEntryItem({}, user.id);
    await entryRecord.receive(link.entry_id, "2026-01-01T12:00:00Z", context);
    await expect(
      entryItem.resolve(
        link.id,
        { outcome: "returned", resolved_at: "2026-02-30T12:00:00Z" },
        context,
      ),
    ).rejects.toThrow("O campo resolved_at é inválido.");
    await expect(
      entryItem.resolve(
        link.id,
        {
          outcome: "returned",
          resolved_at: "2026-01-02T12:00:00Z",
          resolution_document_id: "00000000-0000-0000-0000-000000000000",
        },
        context,
      ),
    ).rejects.toThrow("O campo resolution_document_id é inválido.");
  });

  test("Concurrent closure and linking preserve entry consistency", async () => {
    const user = await orchestrator.createUser();
    const context = { actor_type: "user" as const, actor_user_id: user.id };
    const link = await orchestrator.createEntryItem({}, user.id);
    await entryRecord.receive(link.entry_id, "2026-01-01T12:00:00Z", context);
    await entryItem.resolve(
      link.id,
      { outcome: "returned", resolved_at: "2026-01-02T12:00:00Z" },
      context,
    );
    const item = await orchestrator.createCollectionItem();
    const results = await Promise.allSettled([
      entryRecord.close(link.entry_id, context),
      entryItem.create({ entry_id: link.entry_id, item_id: item.id }, context),
    ]);
    expect(
      results.filter((result) => result.status === "fulfilled"),
    ).toHaveLength(1);
    const entry = await entryRecord.findOneById(link.entry_id);
    const links = await entryItem.listAll({ entry_id: link.entry_id });
    expect(
      entry.status === "closed" &&
        links.some((item) => item.outcome === "pending"),
    ).toBe(false);
  });
});
