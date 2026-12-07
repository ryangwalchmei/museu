import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("entry_records", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    title: {
      type: "varchar(200)",
      notNull: true,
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
    entry_number: {
      type: "varchar(50)",
      notNull: true,
      unique: true,
    },
    received_at: {
      type: "timestamptz",
      notNull: true,
    },
    entry_reason: {
      // donation_offer, purchase_offer, loan, identification, temporary_custody ou other
      type: "text",
      notNull: true,
    },
    depositor_agent_id: {
      //quem entregou.
      type: "uuid",
      references: "agents(id)",
      onDelete: "RESTRICT",
    },
    owner_agent_id: {
      //proprietário informado.
      type: "uuid",
      references: "agents(id)",
      onDelete: "RESTRICT",
    },
    received_by: {
      //quem recebeu.
      type: "uuid",
      references: "users(id)",
      onDelete: "RESTRICT",
    },
    expected_return_date: {
      type: "timestamptz",
    },
    terms: {
      type: "text",
    },
    receipt_document_id: {
      type: "uuid",
      references: "documents(id)",
      onDelete: "RESTRICT",
    },
    status: {
      //draft, open, closed ou cancelled
      type: "text",
      notNull: true,
      default: "draft",
    },
    closed_at: {
      // Obrigatório no encerramento.
      type: "timestamptz",
    },
    notes: {
      type: "text",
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
      references: "entry_records(id)",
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

  pgm.alterColumn("entry_records", "received_at", { notNull: false });
  pgm.sql(`ALTER TABLE entry_records ALTER COLUMN expected_return_date TYPE date
    USING (expected_return_date AT TIME ZONE 'America/Fortaleza')::date;`);

  pgm.sql(`
    LOCK TABLE entry_records IN SHARE ROW EXCLUSIVE MODE;
    CREATE SEQUENCE entry_records_number_seq;
    SELECT setval('entry_records_number_seq',
      COALESCE(MAX(substring(entry_number FROM 4)::bigint), 0) + 1, false)
      FROM entry_records WHERE entry_number ~ '^EN-[0-9]{1,18}$';
  `);

  pgm.addConstraint("entry_records", "entry_records_number_check", {
    check: "length(trim(entry_number)) > 0",
  });
  pgm.addConstraint("entry_records", "entry_records_reason_check", {
    check:
      "entry_reason IN ('donation_offer', 'purchase_offer', 'loan', 'identification', 'temporary_custody', 'other')",
  });
  pgm.addConstraint("entry_records", "entry_records_status_check", {
    check: "status IN ('draft', 'open', 'closed', 'cancelled')",
  });
  pgm.addConstraint("entry_records", "entry_records_receipt_check", {
    check: `(status IN ('draft', 'cancelled') AND received_at IS NULL AND received_by IS NULL)
      OR (status IN ('open', 'closed') AND received_at IS NOT NULL AND received_by IS NOT NULL)`,
  });
  pgm.addConstraint("entry_records", "entry_records_closure_check", {
    check:
      "(status = 'closed' AND closed_at IS NOT NULL AND closed_at >= received_at) OR (status <> 'closed' AND closed_at IS NULL)",
  });
  pgm.addConstraint("entry_records", "entry_records_cancellation_check", {
    check: `(status = 'cancelled' AND cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL
      AND cancellation_reason IS NOT NULL AND length(trim(cancellation_reason)) > 0)
      OR (status <> 'cancelled' AND cancelled_at IS NULL AND cancelled_by IS NULL AND cancellation_reason IS NULL)`,
  });
  pgm.addConstraint("entry_records", "entry_records_void_check", {
    check: `(voided_at IS NULL AND voided_by IS NULL AND void_reason IS NULL)
      OR (voided_at IS NOT NULL AND voided_by IS NOT NULL AND void_reason IS NOT NULL AND length(trim(void_reason)) > 0)`,
  });
  pgm.addConstraint("entry_records", "entry_records_supersedes_check", {
    check: "supersedes_id IS NULL OR supersedes_id <> id",
  });
  pgm.addConstraint("entry_records", "entry_records_return_check", {
    check:
      "expected_return_date IS NULL OR received_at IS NULL OR expected_return_date >= (received_at AT TIME ZONE 'America/Fortaleza')::date",
  });
  pgm.addConstraint("entry_records", "entry_records_title_check", {
    check: "title IS NULL OR length(trim(title)) > 0",
  });

  pgm.createIndex("entry_records", ["status", "created_at", "id"]);
  pgm.createIndex("entry_records", "depositor_agent_id");
  pgm.createIndex("entry_records", "owner_agent_id");
}
