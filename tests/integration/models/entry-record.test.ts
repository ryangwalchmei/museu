import { beforeAll, expect, test } from "@jest/globals";
import database from "infra/database";
import entryRecord from "models/core/entry-record";
import auditEvent from "models/audit-event";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

test("Generate unique numbers for concurrent entries", async () => {
  const entries = await Promise.all(
    Array.from({ length: 8 }, () => orchestrator.createEntryRecord()),
  );
  expect(new Set(entries.map((entry) => entry.entry_number)).size).toBe(8);
  for (const entry of entries) expect(entry.entry_number).toMatch(/^EN-\d{6}$/);
});

test("Allow only one transition when receipt and cancellation compete", async () => {
  const { user } = await orchestrator.createAuthenticatedUser({
    features: ["receive:entry_records"],
  });
  const entry = await orchestrator.createEntryRecord();
  const context = { actor_type: "user" as const, actor_user_id: user.id };
  const results = await Promise.allSettled([
    entryRecord.receive(entry.id, "2026-01-01T12:00:00Z", context),
    entryRecord.cancel(entry.id, "Entrada duplicada", context),
  ]);
  expect(
    results.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(1);
  expect(results.filter((result) => result.status === "rejected")).toHaveLength(
    1,
  );
  const stored = await entryRecord.findOneById(entry.id);
  expect(["open", "cancelled"]).toContain(stored.status);
  const events = await auditEvent.listAll({
    entity_type: "entry_records",
    entity_id: entry.id,
  });
  expect(events).toHaveLength(2);
});

test("Roll back a draft change when its audit record cannot be saved", async () => {
  const entry = await orchestrator.createEntryRecord({ notes: "Original" });
  await expect(
    entryRecord.update(
      entry.id,
      { notes: "Alterada" },
      {
        actor_type: "user",
        actor_user_id: "00000000-0000-0000-0000-000000000000",
      },
    ),
  ).rejects.toThrow();
  expect(await entryRecord.findOneById(entry.id)).toEqual(entry);
  const events = await auditEvent.listAll({
    entity_type: "entry_records",
    entity_id: entry.id,
  });
  expect(events).toHaveLength(1);
});

test("Reject inconsistent receipt data at the database boundary", async () => {
  const entry = await orchestrator.createEntryRecord();
  await expect(
    database.query({
      text: "UPDATE entry_records SET status = 'open' WHERE id = $1",
      values: [entry.id],
    }),
  ).rejects.toThrow();
  expect(await entryRecord.findOneById(entry.id)).toEqual(entry);
});

test("Retain cancelled entries and prevent subsequent receipt", async () => {
  const { user } = await orchestrator.createAuthenticatedUser({
    features: ["cancel:entry_records"],
  });
  const entry = await orchestrator.createEntryRecord();
  const context = { actor_type: "user" as const, actor_user_id: user.id };
  const cancelled = await entryRecord.cancel(entry.id, "Duplicidade", context);
  expect(await entryRecord.findOneById(entry.id)).toEqual(cancelled);
  expect(
    await entryRecord.listAll({
      status: "cancelled",
      search: entry.entry_number,
    }),
  ).toEqual([cancelled]);
  await expect(
    entryRecord.receive(entry.id, "2026-01-01T12:00:00Z", context),
  ).rejects.toMatchObject({
    name: "ValidationError",
    message: "Esta entrada não está em rascunho.",
  });
});

test("Require a meaningful title for new entries", async () => {
  await expect(
    entryRecord.create({ title: "   ", entry_reason: "other" }),
  ).rejects.toMatchObject({
    name: "ValidationError",
    message: "O campo title é inválido.",
  });
  await expect(
    entryRecord.create({ title: "a".repeat(201), entry_reason: "other" }),
  ).rejects.toMatchObject({
    name: "ValidationError",
    message: "O campo title é inválido.",
  });
});

test("Search entries by title and preserve trimmed titles", async () => {
  const entry = await orchestrator.createEntryRecord({
    title: "  Fotografias da família Silva  ",
  });
  expect(entry.title).toBe("Fotografias da família Silva");
  expect(await entryRecord.listAll({ search: "FAMÍLIA SILVA" })).toEqual([
    entry,
  ]);
  const changed = await entryRecord.update(entry.id, {
    title: "Fotografias históricas",
  });
  expect(changed.title).toBe("Fotografias históricas");
});

test("Fill a legacy title after receipt without reopening metadata editing", async () => {
  const { user } = await orchestrator.createAuthenticatedUser({
    features: ["update:entry_records"],
  });
  const entry = await orchestrator.createEntryRecord();
  const received = await entryRecord.receive(entry.id, "2026-01-01T12:00:00Z", {
    actor_type: "user",
    actor_user_id: user.id,
  });
  // Legacy databases allowed null titles; current installations require a title.
  await database.query(
    "ALTER TABLE entry_records ALTER COLUMN title DROP NOT NULL",
  );
  try {
    await database.query({
      text: "UPDATE entry_records SET title = NULL WHERE id = $1",
      values: [entry.id],
    });
    await expect(
      entryRecord.update(entry.id, {
        title: "Título antigo",
        notes: "Alteração proibida",
      }),
    ).rejects.toMatchObject({ name: "ValidationError" });
    const updated = await entryRecord.update(entry.id, {
      title: "Título antigo",
    });
    expect(updated).toEqual({
      ...received,
      title: "Título antigo",
      updated_at: expect.any(Date),
    });
    await expect(
      entryRecord.update(entry.id, { title: "Outro título" }),
    ).rejects.toMatchObject({ name: "ValidationError" });
  } finally {
    await database.query({
      text: "UPDATE entry_records SET title = $2 WHERE id = $1 AND title IS NULL",
      values: [entry.id, entry.title],
    });
    await database.query(
      "ALTER TABLE entry_records ALTER COLUMN title SET NOT NULL",
    );
  }
});
