import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("item_movements", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    item_id: {
      type: "uuid",
      notNull: true,
      references: "collection_items(id)",
      onDelete: "RESTRICT",
    },
    sequence_number: { type: "integer", notNull: true },
    from_location_id: {
      type: "uuid",
      references: "locations(id)",
      onDelete: "RESTRICT",
    },
    to_location_id: {
      type: "uuid",
      notNull: true,
      references: "locations(id)",
      onDelete: "RESTRICT",
    },
    moved_at: { type: "timestamptz", notNull: true },
    reason: { type: "text", notNull: true },
    authorized_by: {
      type: "uuid",
      notNull: true,
      references: "users(id)",
      onDelete: "RESTRICT",
    },
    performed_by_agent_id: {
      type: "uuid",
      references: "agents(id)",
      onDelete: "RESTRICT",
    },
    document_id: {
      type: "uuid",
      references: "documents(id)",
      onDelete: "RESTRICT",
    },
    notes: { type: "text" },
    created_by: {
      type: "uuid",
      notNull: true,
      references: "users(id)",
      onDelete: "RESTRICT",
    },
    updated_by: {
      type: "uuid",
      notNull: true,
      references: "users(id)",
      onDelete: "RESTRICT",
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
    voided_at: {
      type: "timestamptz",
    },
    voided_by: {
      type: "uuid",
      references: "users(id)",
      onDelete: "RESTRICT",
    },
    void_reason: {
      type: "text",
    },
    supersedes_id: {
      type: "uuid",
      unique: true,
      references: "item_movements(id)",
      onDelete: "RESTRICT",
    },
  });
  pgm.addConstraint("item_movements", "item_movements_void_check", {
    check:
      "(voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL) OR (voided_at IS NOT NULL AND voided_by IS NOT NULL AND void_reason IS NOT NULL AND length(trim(void_reason)) > 0)",
  });
  pgm.addConstraint("item_movements", "item_movements_supersedes_check", {
    check: "supersedes_id IS NULL OR supersedes_id <> id",
  });
  pgm.addConstraint("item_movements", "item_movements_sequence_check", {
    check: "sequence_number > 0",
  });
  pgm.addConstraint("item_movements", "item_movements_locations_check", {
    check: "from_location_id IS NULL OR from_location_id <> to_location_id",
  });
  pgm.addConstraint("item_movements", "item_movements_reason_check", {
    check: "length(trim(reason)) > 0",
  });
  pgm.createIndex("item_movements", ["item_id", "sequence_number"], {
    name: "item_movements_active_unique",
    unique: true,
    where: "voided_at IS NULL",
  });
  for (const field of [
    "item_id",
    "from_location_id",
    "to_location_id",
    "authorized_by",
    "performed_by_agent_id",
    "document_id",
    "created_by",
    "updated_by",
    "voided_by",
  ])
    pgm.createIndex("item_movements", field);
}
