import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("materials", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    name: {
      type: "varchar(255)",
      notNull: true,
    },
    description: {
      type: "text",
    },
    reference_uri: {
      type: "text",
    },
    is_active: {
      type: "boolean",
      notNull: true,
      default: true,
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

  pgm.addConstraint("materials", "materials_name_check", {
    check: "length(trim(name)) > 0",
  });

  pgm.addConstraint("materials", "materials_deletion_check", {
    check: `
      (deleted_at IS NULL AND deleted_by IS NULL)
      OR
      (deleted_at IS NOT NULL AND deleted_by IS NOT NULL)
    `,
  });

  pgm.sql(`
    CREATE UNIQUE INDEX materials_name_unique_idx
    ON materials (lower(trim(name)));
  `);

  pgm.createIndex("materials", "deleted_by");
}
