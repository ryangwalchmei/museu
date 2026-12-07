import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("entry_items", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    entry_id: {
      notNull: true,
      type: "uuid",
      references: "entry_records(id)",
      onDelete: "RESTRICT",
    },
    item_id: {
      notNull: true,
      type: "uuid",
      references: "collection_items(id)",
      onDelete: "RESTRICT",
    },
    condition_on_arrival: {
      type: "text",
    },
    completeness_notes: {
      type: "text",
    },
    outcome: {
      default: "pending",
      type: "text",
      notNull: true,
    },
    resolved_at: {
      type: "timestamptz",
    },
    resolution_document_id: {
      type: "uuid",
      references: "documents(id)",
      onDelete: "RESTRICT",
    },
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
      references: "entry_items(id)",
      onDelete: "RESTRICT",
    },
  });
  pgm.addConstraint("entry_items", "entry_items_outcome_check", {
    check: "outcome IN ('pending', 'accessioned', 'returned', 'other')",
  });
  pgm.addConstraint("entry_items", "entry_items_resolution_check", {
    check:
      "(outcome = 'pending' AND resolved_at IS NULL AND resolution_document_id IS NULL) OR (outcome <> 'pending' AND resolved_at IS NOT NULL)",
  });
  pgm.addConstraint("entry_items", "entry_items_void_check", {
    check:
      "(voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL) OR (voided_at IS NOT NULL AND voided_by IS NOT NULL AND void_reason IS NOT NULL AND length(trim(void_reason)) > 0)",
  });
  pgm.addConstraint("entry_items", "entry_items_supersedes_check", {
    check: "supersedes_id IS NULL OR supersedes_id <> id",
  });
  pgm.createIndex("entry_items", ["entry_id", "item_id"], {
    name: "entry_items_active_unique",
    unique: true,
    where: "voided_at IS NULL",
  });
  for (const field of [
    "entry_id",
    "item_id",
    "resolution_document_id",
    "created_by",
    "updated_by",
    "voided_by",
  ]) {
    pgm.createIndex("entry_items", field);
  }
}
