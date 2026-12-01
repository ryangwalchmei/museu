import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("categories", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    parent_id: {
      type: "uuid",
      references: "categories(id)",
      onDelete: "RESTRICT",
    },
    code: {
      type: "varchar(30)",
      notNull: true,
      unique: true,
    },
    name: {
      type: "varchar(150)",
      notNull: true,
    },
    description: {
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
      default: pgm.func("timezone('utc', now())"),
    },
    updated_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("timezone('utc', now())"),
    },
    deleted_at: {
      type: "timestamptz",
    },
    deleted_by: {
      type: "uuid",
      references: "users(id)",
    },
  });

  pgm.addConstraint("categories", "categories_parent_check", {
    check: "parent_id <> id",
  });

  pgm.addConstraint("categories", "categories_code_check", {
    check: "code ~ '^[A-Z0-9-]+$'",
  });

  pgm.addConstraint("categories", "categories_name_check", {
    check: "length(trim(name)) > 0",
  });

  pgm.addConstraint("categories", "categories_deletion_check", {
    check: `
      (deleted_at IS NULL AND deleted_by IS NULL)
      OR
      (deleted_at IS NOT NULL AND deleted_by IS NOT NULL)
    `,
  });

  pgm.createIndex("categories", "parent_id");
  pgm.createIndex("categories", "deleted_by");
}
