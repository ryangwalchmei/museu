import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("documents", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    title: {
      type: "varchar(255)",
      notNull: true,
    },
    document_type: {
      type: "text",
      notNull: true,
    },
    reference_number: {
      type: "varchar(100)",
    },
    document_date: {
      type: "timestamptz",
      default: null,
    },
    date_description: {
      type: "text",
    },
    author_agent_id: {
      type: "uuid",
      references: "agents(id)",
      onDelete: "RESTRICT",
    },
    storage_key: {
      type: "text",
    },
    external_url: {
      type: "text",
    },
    mime_type: {
      type: "varchar(150)",
    },
    size_bytes: {
      type: "bigint",
    },
    checksum_sha256: {
      type: "varchar(64)",
    },
    physical_location_id: {
      type: "uuid",
      references: "locations(id)",
      onDelete: "RESTRICT",
    },
    description: {
      type: "text",
    },
    access_level: {
      type: "text",
      notNull: true,
      default: "internal",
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

  pgm.addConstraint("documents", "documents_access_level_check", {
    check: "access_level IN ('internal', 'restricted', 'public')",
  });
}
