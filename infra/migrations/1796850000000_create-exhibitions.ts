import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createSequence("exhibitions_code_seq");
  pgm.createTable("exhibitions", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    code: { type: "varchar(50)", notNull: true, unique: true },
    title: { type: "varchar(255)", notNull: true },
    description: { type: "text" },
    exhibition_type: { type: "text", notNull: true },
    organizer_agent_id: {
      type: "uuid",
      references: "agents(id)",
      onDelete: "RESTRICT",
    },
    curator_agent_id: {
      type: "uuid",
      references: "agents(id)",
      onDelete: "RESTRICT",
    },
    location_id: {
      type: "uuid",
      references: "locations(id)",
      onDelete: "RESTRICT",
    },
    starts_on: { type: "date" },
    ends_on: { type: "date" },
    status: { type: "text", notNull: true, default: "draft" },
    is_public: { type: "boolean", notNull: true, default: false },
    internal_notes: { type: "text" },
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
    deleted_at: { type: "timestamptz" },
    deleted_by: { type: "uuid", references: "users(id)", onDelete: "RESTRICT" },
    cancelled_at: { type: "timestamptz" },
    cancelled_by: {
      type: "uuid",
      references: "users(id)",
      onDelete: "RESTRICT",
    },
    cancellation_reason: { type: "text" },
  });
  pgm.addConstraint("exhibitions", "exhibitions_type_check", {
    check:
      "exhibition_type IN ('permanent','temporary','travelling','virtual')",
  });
  pgm.addConstraint("exhibitions", "exhibitions_status_check", {
    check: "status IN ('draft','scheduled','active','finished','cancelled')",
  });
  pgm.addConstraint("exhibitions", "exhibitions_title_check", {
    check: "length(btrim(title)) > 0 AND length(btrim(code)) > 0",
  });
  pgm.addConstraint("exhibitions", "exhibitions_dates_check", {
    check: "ends_on IS NULL OR starts_on IS NULL OR ends_on >= starts_on",
  });
  pgm.addConstraint("exhibitions", "exhibitions_schedule_check", {
    check: "status <> 'scheduled' OR starts_on IS NOT NULL",
  });
  pgm.addConstraint("exhibitions", "exhibitions_deleted_check", {
    check:
      "(deleted_at IS NULL AND deleted_by IS NULL) OR (deleted_at IS NOT NULL AND deleted_by IS NOT NULL AND status='draft')",
  });
  pgm.addConstraint("exhibitions", "exhibitions_cancelled_check", {
    check:
      "(status='cancelled' AND cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL AND cancellation_reason IS NOT NULL AND length(btrim(cancellation_reason)) > 0) OR (status <> 'cancelled' AND cancelled_at IS NULL AND cancelled_by IS NULL AND cancellation_reason IS NULL)",
  });
  pgm.createIndex("exhibitions", ["status", "starts_on", "id"]);
  pgm.createIndex("exhibitions", "organizer_agent_id");
  pgm.createIndex("exhibitions", "curator_agent_id");
  pgm.createIndex("exhibitions", "location_id");
}
