import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("acquisitions", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    acquisition_number: {
      type: "varchar(50)",
      notNull: true,
      unique: true,
    },
    method: {
      type: "text",
      notNull: true,
    },
    source_agent_id: {
      type: "uuid",
      references: "agents(id)",
      onDelete: "RESTRICT",
    },
    acquisition_date: {
      type: "date",
    },
    date_description: {
      type: "text",
    },
    status: {
      type: "text",
      notNull: true,
      default: "draft",
    },
    title_document_id: {
      type: "uuid",
      references: "documents(id)",
      onDelete: "RESTRICT",
    },
    approved_by: {
      type: "uuid",
      references: "users(id)",
      onDelete: "RESTRICT",
    },
    approved_at: {
      type: "timestamptz",
    },
    total_amount: {
      type: "numeric(18,2)",
    },
    currency: {
      type: "char(3)",
    },
    restrictions: {
      type: "text",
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
      references: "acquisitions(id)",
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

  pgm.addConstraint("acquisitions", "acquisitions_number_check", {
    check: "length(trim(acquisition_number)) > 0",
  });
  pgm.addConstraint("acquisitions", "acquisitions_method_check", {
    check:
      "method IN ('donation', 'purchase', 'transfer', 'exchange', 'other')",
  });
  pgm.addConstraint("acquisitions", "acquisitions_status_check", {
    check: "status IN ('draft', 'approved', 'cancelled')",
  });
  pgm.addConstraint("acquisitions", "acquisitions_approval_check", {
    check:
      "(status = 'approved' AND approved_by IS NOT NULL AND approved_at IS NOT NULL) OR (status <> 'approved' AND approved_by IS NULL AND approved_at IS NULL)",
  });
  pgm.addConstraint("acquisitions", "acquisitions_amount_check", {
    check:
      "total_amount IS NULL OR (total_amount >= 0 AND total_amount <> 'NaN'::numeric AND currency IS NOT NULL)",
  });
  pgm.addConstraint("acquisitions", "acquisitions_currency_check", {
    check: "currency IS NULL OR currency ~ '^[A-Z]{3}$'",
  });
  pgm.addConstraint("acquisitions", "acquisitions_void_check", {
    check:
      "(voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL) OR (voided_at IS NOT NULL AND voided_by IS NOT NULL AND void_reason IS NOT NULL AND length(trim(void_reason)) > 0)",
  });
  pgm.addConstraint("acquisitions", "acquisitions_supersedes_check", {
    check: "supersedes_id IS NULL OR supersedes_id <> id",
  });
  pgm.addConstraint("acquisitions", "acquisitions_cancellation_check", {
    check:
      "(status = 'cancelled' AND cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL AND cancellation_reason IS NOT NULL AND length(trim(cancellation_reason)) > 0) OR (status <> 'cancelled' AND cancelled_at IS NULL AND cancelled_by IS NULL AND cancellation_reason IS NULL)",
  });

  pgm.createIndex("acquisitions", ["status", "created_at", "id"]);
  for (const field of [
    "source_agent_id",
    "title_document_id",
    "approved_by",
    "created_by",
    "updated_by",
    "voided_by",
    "cancelled_by",
  ]) {
    pgm.createIndex("acquisitions", field);
  }
  pgm.sql("LOCK TABLE acquisitions IN SHARE ROW EXCLUSIVE MODE;");
  pgm.createSequence("acquisitions_number_seq");
  pgm.sql(`
    SELECT setval('acquisitions_number_seq',
      COALESCE(MAX(substring(acquisition_number FROM 4)::bigint), 0) + 1, false)
    FROM acquisitions WHERE acquisition_number ~ '^AQ-[0-9]{1,18}$';
  `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("acquisitions");
}
