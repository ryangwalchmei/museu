import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("audit_events", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    occurred_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
    actor_user_id: {
      type: "uuid",
      references: "users(id)",
      onDelete: "RESTRICT",
    },
    actor_type: { type: "text", notNull: true },
    action: { type: "text", notNull: true },
    entity_type: { type: "text", notNull: true },
    entity_id: { type: "uuid", notNull: true },
    before_data: { type: "jsonb" },
    after_data: { type: "jsonb" },
    reason: { type: "text" },
    request_id: { type: "uuid" },
  });

  pgm.addConstraint("audit_events", "audit_events_actor_check", {
    check:
      "actor_type IN ('user', 'system', 'migration') AND (actor_type <> 'user' OR actor_user_id IS NOT NULL)",
  });
  pgm.addConstraint("audit_events", "audit_events_action_check", {
    check:
      "action IN ('create', 'update', 'soft_delete', 'restore', 'publish', 'unpublish', 'approve', 'cancel', 'void', 'supersede', 'move', 'close')",
  });
  pgm.addConstraint("audit_events", "audit_events_entity_check", {
    check: "length(trim(entity_type)) > 0",
  });
  pgm.addConstraint("audit_events", "audit_events_reason_check", {
    check:
      "action NOT IN ('soft_delete', 'restore', 'cancel', 'void') OR (reason IS NOT NULL AND length(trim(reason)) > 0)",
  });
  pgm.createIndex("audit_events", [
    "entity_type",
    "entity_id",
    "occurred_at",
    "id",
  ]);
  pgm.createIndex("audit_events", ["actor_user_id", "occurred_at"]);
  pgm.createIndex("audit_events", "request_id");
  pgm.createIndex("audit_events", ["occurred_at", "id"]);

  pgm.sql(`
    CREATE FUNCTION prevent_audit_event_changes() RETURNS trigger AS $$
    BEGIN
      RAISE EXCEPTION 'Audit events are immutable';
    END;
    $$ LANGUAGE plpgsql;

    CREATE TRIGGER audit_events_immutable
    BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_events
    FOR EACH STATEMENT EXECUTE FUNCTION prevent_audit_event_changes();
  `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("audit_events");
  pgm.sql("DROP FUNCTION prevent_audit_event_changes();");
}
