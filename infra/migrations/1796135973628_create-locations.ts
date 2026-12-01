import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("locations", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    parent_id: {
      type: "uuid",
      references: "locations(id)",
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
    location_type: {
      type: "text",
      notNull: true,
    },
    description: {
      type: "text",
    },
    address: {
      type: "text",
    },
    access_notes: {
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

  pgm.addConstraint("locations", "locations_parent_check", {
    check: "parent_id <> id",
  });

  pgm.addConstraint("locations", "locations_code_check", {
    check: "code ~ '^[A-Z0-9-]+$'",
  });

  pgm.addConstraint("locations", "locations_name_check", {
    check: "length(trim(name)) > 0",
  });

  pgm.addConstraint("locations", "locations_type_check", {
    check: `
      location_type IN (
        'building',
        'floor',
        'room',
        'area',
        'cabinet',
        'shelf',
        'drawer',
        'box',
        'display_case',
        'external',
        'other'
      )
    `,
  });

  pgm.addConstraint("locations", "locations_deletion_check", {
    check: `
      (deleted_at IS NULL AND deleted_by IS NULL)
      OR
      (deleted_at IS NOT NULL AND deleted_by IS NOT NULL)
    `,
  });

  pgm.createIndex("locations", "parent_id");
  pgm.createIndex("locations", "location_type");
  pgm.createIndex("locations", "deleted_by");
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("locations");
}
