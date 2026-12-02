import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("agents", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    agent_type: {
      type: "text",
      notNull: true,
      default: "person",
    },
    name: {
      type: "varchar(255)",
      notNull: true,
    },
    alternative_names: {
      type: "text[]",
      notNull: true,
      default: "{}",
    },
    biography: {
      type: "text",
    },
    start_year: {
      type: "integer",
    },
    end_year: {
      type: "integer",
    },
    date_description: {
      type: "text",
    },
    email: {
      type: "varchar(255)",
    },
    phone: {
      type: "varchar(50)",
    },
    address: {
      type: "text",
    },
    website_url: {
      type: "text",
    },
    internal_notes: {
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

  pgm.addConstraint("agents", "agents_type_check", {
    check: `
      agent_type IN (
        'person',
        'organization',
        'family',
        'group',
        'other'
      )
    `,
  });

  pgm.addConstraint("agents", "agents_name_check", {
    check: "length(trim(name)) > 0",
  });

  pgm.addConstraint("agents", "agents_year_range_check", {
    check: `
      start_year IS NULL
      OR end_year IS NULL
      OR start_year <= end_year
    `,
  });

  pgm.addConstraint("agents", "agents_alternative_names_check", {
    check: `
      array_position(alternative_names, NULL::text) IS NULL
    `,
  });

  pgm.addConstraint("agents", "agents_deletion_check", {
    check: `
      (deleted_at IS NULL AND deleted_by IS NULL)
      OR
      (deleted_at IS NOT NULL AND deleted_by IS NOT NULL)
    `,
  });

  pgm.createIndex("agents", "name");
  pgm.createIndex("agents", "agent_type");
  pgm.createIndex("agents", "deleted_by");

  pgm.createIndex("agents", "alternative_names", {
    method: "gin",
  });
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("agents");
}
