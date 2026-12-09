import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("loan_items", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    loan_id: {
      notNull: true,
      type: "uuid",
      references: "loans(id)",
      onDelete: "RESTRICT",
    },
    item_id: {
      notNull: true,
      type: "uuid",
      references: "collection_items(id)",
      onDelete: "RESTRICT",
    },
    status: { type: "text", notNull: true, default: "planned" },
    agreed_value: { type: "numeric(18,2)" },
    currency: { type: "char(3)" },
    dispatched_at: { type: "timestamptz" },
    received_at: { type: "timestamptz" },
    returned_at: { type: "timestamptz" },
    special_conditions: { type: "text" },
    cancelled_at: { type: "timestamptz" },
    cancelled_by: {
      type: "uuid",
      references: "users(id)",
      onDelete: "RESTRICT",
    },
    cancellation_reason: { type: "text" },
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
      references: "loan_items(id)",
      onDelete: "RESTRICT",
    },
  });
  pgm.addConstraint("loan_items", "loan_items_void_check", {
    check:
      "(voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL) OR (voided_at IS NOT NULL AND voided_by IS NOT NULL AND void_reason IS NOT NULL AND length(trim(void_reason)) > 0)",
  });
  pgm.addConstraint("loan_items", "loan_items_supersedes_check", {
    check: "supersedes_id IS NULL OR supersedes_id <> id",
  });
  pgm.addConstraint("loan_items", "loan_items_status_check", {
    check:
      "status IN ('planned', 'dispatched', 'received', 'returned', 'cancelled')",
  });
  pgm.addConstraint("loan_items", "loan_items_value_check", {
    check:
      "(agreed_value IS NULL AND currency IS NULL) OR (agreed_value IS NOT NULL AND agreed_value >= 0 AND agreed_value <> 'NaN'::numeric AND currency IS NOT NULL AND currency ~ '^[A-Z]{3}$')",
  });
  pgm.addConstraint("loan_items", "loan_items_dates_check", {
    check:
      "(status IN ('planned', 'cancelled') AND dispatched_at IS NULL AND received_at IS NULL AND returned_at IS NULL) OR (status = 'dispatched' AND dispatched_at IS NOT NULL AND received_at IS NULL AND returned_at IS NULL) OR (status = 'received' AND dispatched_at IS NOT NULL AND received_at IS NOT NULL AND received_at >= dispatched_at AND returned_at IS NULL) OR (status = 'returned' AND dispatched_at IS NOT NULL AND received_at IS NOT NULL AND returned_at IS NOT NULL AND received_at >= dispatched_at AND returned_at >= received_at)",
  });
  pgm.addConstraint("loan_items", "loan_items_cancellation_check", {
    check:
      "(status = 'cancelled' AND cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL AND cancellation_reason IS NOT NULL AND length(btrim(cancellation_reason)) > 0) OR (status <> 'cancelled' AND cancelled_at IS NULL AND cancelled_by IS NULL AND cancellation_reason IS NULL)",
  });
  pgm.createIndex("loan_items", ["loan_id", "item_id"], {
    name: "loan_items_active_unique",
    unique: true,
    where: "voided_at IS NULL",
  });
  for (const field of [
    "loan_id",
    "item_id",
    "cancelled_by",
    "created_by",
    "updated_by",
    "voided_by",
  ]) {
    pgm.createIndex("loan_items", field);
  }
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("loan_items");
}
