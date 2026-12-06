import { beforeAll, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import database from "infra/database";
import auditEvent from "models/audit-event";
import collectionItem from "models/core/collection-item";
import itemIdentifier from "models/core/item-identifier";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

test("Store only approved scalar snapshot fields", async () => {
  const event = await orchestrator.createAuditEvent({
    after_data: {
      title: "Item seguro",
      password: "secret",
      token: "secret",
      internal_notes: "private",
      credentials: { key: "secret" },
      value: { password: "nested secret" },
    },
  });
  expect(event.after_data).toEqual({ title: "Item seguro" });
  const identifierEvent = await orchestrator.createAuditEvent({
    entity_type: "item_identifiers",
    after_data: {
      value: "ABC",
      notes: "private",
      password: "secret",
      metadata: { token: "secret" },
    },
  });
  expect(identifierEvent.after_data).toEqual({ value: "ABC" });
});

test("Require a user ID for a user actor and a reason for destructive actions", async () => {
  await expect(
    orchestrator.createAuditEvent({}, { actor_type: "user" }),
  ).rejects.toMatchObject({
    name: "ValidationError",
    message: "O campo actor_user_id é inválido.",
  });
  for (const action of ["soft_delete", "restore", "cancel", "void"] as const) {
    await expect(
      orchestrator.createAuditEvent(
        { action },
        { actor_type: "system", reason: " " },
      ),
    ).rejects.toMatchObject({
      name: "ValidationError",
      message: "Justificativa obrigatória.",
    });
  }
  const event = await orchestrator.createAuditEvent(
    { action: "void" },
    { actor_type: "migration", reason: " Correção da importação " },
  );
  expect(event.actor_type).toBe("migration");
  expect(event.reason).toBe("Correção da importação");
});

test("Reject database updates, deletions and truncation of audit events", async () => {
  const event = await orchestrator.createAuditEvent();
  await expect(
    database.query({
      text: "UPDATE audit_events SET reason = 'alterada' WHERE id = $1",
      values: [event.id],
    }),
  ).rejects.toMatchObject({ cause: { message: "Audit events are immutable" } });
  await expect(
    database.query({
      text: "DELETE FROM audit_events WHERE id = $1",
      values: [event.id],
    }),
  ).rejects.toMatchObject({ cause: { message: "Audit events are immutable" } });
  await expect(database.query("TRUNCATE audit_events")).rejects.toMatchObject({
    cause: { message: "Audit events are immutable" },
  });
  expect(await auditEvent.findOneById(event.id)).toEqual({
    ...event,
    actor_username: null,
  });
});

test("Record before and after values of identifiers and retain audit after soft deletion", async () => {
  const { user } = await orchestrator.createAuthenticatedUser();
  const item = await orchestrator.createCollectionItem();
  const context = {
    actor_type: "user" as const,
    actor_user_id: user.id,
    request_id: randomUUID(),
  };
  const identifier = await itemIdentifier.create(
    { item_id: item.id, identifier_type: "Antigo", value: "A" },
    context,
  );
  const updated = await itemIdentifier.update(
    identifier.id,
    { value: "B" },
    context,
  );
  await itemIdentifier.softDelete(
    identifier.id,
    user.id,
    "Código incorreto",
    context,
  );
  const events = await auditEvent.listAll({ entity_id: identifier.id });
  expect(events.map((event) => event.action).sort()).toEqual([
    "create",
    "soft_delete",
    "update",
  ]);
  const change = events.find((event) => event.action === "update")!;
  expect(change.before_data).toEqual({
    ...JSON.parse(JSON.stringify(identifier)),
    notes: undefined,
  });
  expect(change.after_data).toEqual({
    ...JSON.parse(JSON.stringify(updated)),
    notes: undefined,
  });
  const deletion = events.find((event) => event.action === "soft_delete")!;
  expect(deletion.actor_user_id).toBe(user.id);
  expect(deletion.reason).toBe("Código incorreto");
  expect(deletion.request_id).toBe(context.request_id);
  expect(deletion.after_data?.deleted_by).toBe(user.id);
});

test("Roll back both entities when inserting the audit event fails", async () => {
  const { user } = await orchestrator.createAuthenticatedUser();
  const item = await orchestrator.createCollectionItem({ title: "Antes" });
  const identifier = await orchestrator.createItemIdentifier({
    item_id: item.id,
  });
  const initial = await database.query(
    "SELECT count(*)::integer AS count FROM collection_items",
  );
  const initialIdentifiers = await database.query(
    "SELECT count(*)::integer AS count FROM item_identifiers",
  );
  const initialEvents = await database.query(
    "SELECT count(*)::integer AS count FROM audit_events",
  );

  await database.query(`
    CREATE FUNCTION reject_test_audit() RETURNS trigger AS $$
    BEGIN RAISE EXCEPTION 'Test audit failure'; END;
    $$ LANGUAGE plpgsql;
    CREATE TRIGGER reject_test_audit BEFORE INSERT ON audit_events
    FOR EACH ROW EXECUTE FUNCTION reject_test_audit();
  `);

  try {
    await expect(
      collectionItem.create({ title: "Não persistir" }, user.id),
    ).rejects.toThrow("Test audit failure");
    await expect(
      collectionItem.update(
        item.id,
        { publication_status: "published" },
        user.id,
      ),
    ).rejects.toThrow("Test audit failure");
    await expect(
      collectionItem.softDelete(item.id, user.id, "Teste"),
    ).rejects.toThrow("Test audit failure");
    await expect(
      itemIdentifier.create({
        item_id: item.id,
        identifier_type: "Outro",
        value: "X",
      }),
    ).rejects.toThrow("Test audit failure");
    await expect(
      itemIdentifier.update(identifier.id, { value: "Mudou" }),
    ).rejects.toThrow("Test audit failure");
    await expect(
      itemIdentifier.softDelete(identifier.id, user.id, "Teste"),
    ).rejects.toThrow("Test audit failure");
  } finally {
    await database.query(
      "DROP TRIGGER reject_test_audit ON audit_events; DROP FUNCTION reject_test_audit()",
    );
  }

  expect(await collectionItem.findOneById(item.id)).toEqual(item);
  expect(await itemIdentifier.findOneById(identifier.id)).toEqual(identifier);
  expect(
    (
      await database.query(
        "SELECT count(*)::integer AS count FROM collection_items",
      )
    ).rows,
  ).toEqual(initial.rows);
  expect(
    (
      await database.query(
        "SELECT count(*)::integer AS count FROM item_identifiers",
      )
    ).rows,
  ).toEqual(initialIdentifiers.rows);
  expect(
    (
      await database.query(
        "SELECT count(*)::integer AS count FROM audit_events",
      )
    ).rows,
  ).toEqual(initialEvents.rows);
  expect(
    (
      await database.query({
        text: "SELECT * FROM collection_item_publication_events WHERE collection_item_id = $1",
        values: [item.id],
      })
    ).rows,
  ).toEqual([]);
});
