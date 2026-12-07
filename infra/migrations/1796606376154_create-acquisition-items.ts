import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("acquisition_items", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    acquisition_id: {
      notNull: true,
      type: "uuid",
      references: "acquisitions(id)",
      onDelete: "RESTRICT",
    },
    item_id: {
      notNull: true,
      type: "uuid",
      references: "collection_items(id)",
      onDelete: "RESTRICT",
    },
    entry_item_id: {
      type: "uuid",
      references: "entry_items(id)",
      onDelete: "RESTRICT",
    },
    accessioned_on: { type: "date" },
    notes: {
      type: "text",
    },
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
      references: "acquisition_items(id)",
      onDelete: "RESTRICT",
    },
  });
  pgm.addConstraint("acquisition_items", "acquisition_items_void_check", {
    check:
      "(voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL) OR (voided_at IS NOT NULL AND voided_by IS NOT NULL AND void_reason IS NOT NULL AND length(trim(void_reason)) > 0)",
  });
  pgm.addConstraint("acquisition_items", "acquisition_items_supersedes_check", {
    check: "supersedes_id IS NULL OR supersedes_id <> id",
  });
  pgm.createIndex("acquisition_items", ["acquisition_id", "item_id"], {
    name: "acquisition_items_active_unique",
    unique: true,
    where: "voided_at IS NULL",
  });
  for (const field of [
    "acquisition_id",
    "item_id",
    "entry_item_id",
    "created_by",
    "updated_by",
    "voided_by",
  ]) {
    pgm.createIndex("acquisition_items", field);
  }
}
