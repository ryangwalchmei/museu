import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("item_agent_roles", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    item_id: {
      type: "uuid",
      notNull: true,
      references: "collection_items(id)",
      onDelete: "RESTRICT",
    },
    agent_id: {
      type: "uuid",
      notNull: true,
      references: "agents(id)",
      onDelete: "RESTRICT",
    },
    role: { type: "text", notNull: true },
    attribution_status: { type: "text", notNull: true },
    start_year: { type: "integer" },
    end_year: { type: "integer" },
    date_description: { type: "text" },
    source_document_id: {
      type: "uuid",
      references: "documents(id)",
      onDelete: "RESTRICT",
    },
    notes: { type: "text" },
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
    deleted_at: { type: "timestamptz" },
    deleted_by: { type: "uuid", references: "users(id)", onDelete: "RESTRICT" },
  });

  pgm.addConstraint("item_agent_roles", "item_agent_roles_role_check", {
    check:
      "role IN ('creator', 'manufacturer', 'designer', 'former_owner', 'user', 'other')",
  });
  pgm.addConstraint("item_agent_roles", "item_agent_roles_attribution_check", {
    check: "attribution_status IN ('confirmed', 'attributed', 'uncertain')",
  });
  pgm.addConstraint("item_agent_roles", "item_agent_roles_years_check", {
    check: "start_year IS NULL OR end_year IS NULL OR start_year <= end_year",
  });

  pgm.createIndex("item_agent_roles", "item_id");
  pgm.createIndex("item_agent_roles", "agent_id");
  pgm.createIndex("item_agent_roles", "source_document_id");
}
