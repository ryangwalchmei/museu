import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createSequence("loans_number_seq");
  pgm.createTable("loans", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    loan_number: { type: "varchar(50)", notNull: true, unique: true },
    direction: { type: "text", notNull: true },
    counterparty_agent_id: {
      type: "uuid",
      notNull: true,
      references: "agents(id)",
      onDelete: "RESTRICT",
    },
    contact_agent_id: {
      type: "uuid",
      references: "agents(id)",
      onDelete: "RESTRICT",
    },
    purpose: { type: "text", notNull: true },
    status: { type: "text", notNull: true, default: "draft" },
    starts_on: { type: "date" },
    due_on: { type: "date" },
    closed_at: { type: "timestamptz" },
    approved_by: {
      type: "uuid",
      references: "users(id)",
      onDelete: "RESTRICT",
    },
    approved_at: { type: "timestamptz" },
    agreement_document_id: {
      type: "uuid",
      references: "documents(id)",
      onDelete: "RESTRICT",
    },
    insurance_document_id: {
      type: "uuid",
      references: "documents(id)",
      onDelete: "RESTRICT",
    },
    exhibition_id: {
      type: "uuid",
      references: "exhibitions(id)",
      onDelete: "RESTRICT",
    },
    terms: { type: "text" },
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
      references: "loans(id)",
      onDelete: "RESTRICT",
    },
    cancelled_at: {
      type: "timestamptz",
    },
    cancelled_by: {
      type: "uuid",
      references: "users(id)",
      onDelete: "RESTRICT",
    },
    cancellation_reason: {
      type: "text",
    },
  });

  pgm.addConstraint("loans", "loans_number_check", {
    check: "length(btrim(loan_number)) > 0",
  });
  pgm.addConstraint("loans", "loans_direction_check", {
    check: "direction IN ('incoming', 'outgoing')",
  });
  pgm.addConstraint("loans", "loans_purpose_check", {
    check: "length(btrim(purpose)) > 0",
  });
  pgm.addConstraint("loans", "loans_status_check", {
    check: "status IN ('draft', 'approved', 'active', 'closed', 'cancelled')",
  });
  pgm.addConstraint("loans", "loans_dates_check", {
    check: "starts_on IS NULL OR due_on IS NULL OR due_on >= starts_on",
  });
  pgm.addConstraint("loans", "loans_approval_check", {
    check:
      "(approved_by IS NULL AND approved_at IS NULL) OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)",
  });
  pgm.addConstraint("loans", "loans_approved_status_check", {
    check:
      "status NOT IN ('approved', 'active', 'closed') OR approved_at IS NOT NULL",
  });
  pgm.addConstraint("loans", "loans_active_dates_check", {
    check:
      "status NOT IN ('active', 'closed') OR (starts_on IS NOT NULL AND due_on IS NOT NULL)",
  });
  pgm.addConstraint("loans", "loans_closed_check", {
    check:
      "(status = 'closed' AND closed_at IS NOT NULL) OR (status <> 'closed' AND closed_at IS NULL)",
  });
  pgm.addConstraint("loans", "loans_void_check", {
    check:
      "(voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL) OR (voided_at IS NOT NULL AND voided_by IS NOT NULL AND void_reason IS NOT NULL AND length(btrim(void_reason)) > 0)",
  });
  pgm.addConstraint("loans", "loans_supersedes_check", {
    check: "supersedes_id IS NULL OR supersedes_id <> id",
  });
  pgm.addConstraint("loans", "loans_cancellation_check", {
    check:
      "(status = 'cancelled' AND cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL AND cancellation_reason IS NOT NULL AND length(btrim(cancellation_reason)) > 0) OR (status <> 'cancelled' AND cancelled_at IS NULL AND cancelled_by IS NULL AND cancellation_reason IS NULL)",
  });
  pgm.createIndex("loans", ["status", "created_at", "id"]);
  pgm.createIndex("loans", "counterparty_agent_id");
  pgm.createIndex("loans", "contact_agent_id");
  pgm.createIndex("loans", "agreement_document_id");
  pgm.createIndex("loans", "insurance_document_id");
  pgm.createIndex("loans", "exhibition_id");
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("loans");
  pgm.dropSequence("loans_number_seq");
}
