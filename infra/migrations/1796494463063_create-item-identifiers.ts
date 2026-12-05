import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("item_identifiers", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    item_id: {
      type: "uuid",
      references: "collection_items(id)",
      onDelete: "RESTRICT",
      notNull: true,
    },
    identifier_type: {
      type: "text",
      notNull: true,
    },
    value: {
      type: "text",
      notNull: true,
    },
    issuer_agent_id: {
      type: "uuid",
      references: "agents(id)",
      onDelete: "RESTRICT",
    },
    notes: {
      type: "text",
    },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
    updated_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
    deleted_at: {
      type: "timestamptz",
    },
    deleted_by: {
      type: "uuid",
      references: "users(id)",
      onDelete: "RESTRICT",
    },
  });

  pgm.addConstraint("item_identifiers", "item_identifiers_type_not_empty", {
    check: "length(trim(identifier_type)) > 0",
  });

  pgm.addConstraint("item_identifiers", "item_identifiers_value_not_empty", {
    check: "length(trim(value)) > 0",
  });

  pgm.sql(`
    CREATE UNIQUE INDEX item_identifiers_active_unique
    ON item_identifiers (item_id, lower(trim(identifier_type)), lower(trim(value)))
    WHERE deleted_at IS NULL;
  `);
}
