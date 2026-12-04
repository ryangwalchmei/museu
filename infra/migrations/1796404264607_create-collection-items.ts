import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("collection_items", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    record_code: {
      type: "varchar(50)",
      notNull: true,
    },
    accession_number: {
      type: "varchar(80)",
    },
    collection_id: {
      type: "uuid",
      references: "collections(id)",
      onDelete: "RESTRICT",
    },
    category_id: {
      type: "uuid",
      references: "categories(id)",
      onDelete: "RESTRICT",
    },
    parent_item_id: {
      type: "uuid",
      references: "collection_items(id)",
      onDelete: "RESTRICT",
    },
    title: {
      type: "varchar(255)",
      notNull: true,
    },
    object_name: {
      type: "varchar(150)",
    },
    description: {
      type: "text",
    },
    historical_context: {
      type: "text",
    },
    provenance_summary: {
      type: "text",
    },
    production_start_year: {
      type: "integer",
    },
    production_end_year: {
      type: "integer",
    },
    production_date_description: {
      type: "text",
    },
    production_place: {
      type: "text",
    },
    inscriptions: {
      type: "text",
    },
    cataloguing_status: {
      type: "text",
      notNull: true,
      default: "minimal",
    },
    accession_status: {
      type: "text",
      notNull: true,
      default: "not_accessioned",
    },
    publication_status: {
      type: "text",
      notNull: true,
      default: "draft",
    },
    published_at: {
      type: "timestamptz",
      default: null,
    },
    published_by: {
      type: "uuid",
      references: "users(id)",
      onDelete: "RESTRICT",
      default: null,
    },
    is_featured: { type: "boolean", notNull: true, default: false },
    internal_notes: { type: "text" },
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

  pgm.sql(`
    CREATE UNIQUE INDEX collection_items_record_code_unique ON collection_items (lower(trim(record_code)));
    CREATE UNIQUE INDEX collection_items_accession_number_unique ON collection_items (lower(trim(accession_number)));
  `);
  pgm.addConstraint(
    "collection_items",
    "collection_items_cataloguing_status_check",
    { check: "cataloguing_status IN ('minimal', 'in_progress', 'reviewed')" },
  );
  pgm.addConstraint(
    "collection_items",
    "collection_items_accession_status_check",
    {
      check:
        "accession_status IN ('not_accessioned', 'accessioned', 'deaccessioned')",
    },
  );
  pgm.addConstraint(
    "collection_items",
    "collection_items_accession_number_check",
    {
      check:
        "accession_status <> 'accessioned' OR (accession_number IS NOT NULL AND length(trim(accession_number)) > 0)",
    },
  );
  pgm.addConstraint("collection_items", "collection_items_publication_check", {
    check:
      "(publication_status = 'draft' AND published_at IS NULL AND published_by IS NULL) OR (publication_status = 'published' AND published_at IS NOT NULL AND published_by IS NOT NULL)",
  });
  pgm.addConstraint("collection_items", "collection_items_featured_check", {
    check: "NOT is_featured OR publication_status = 'published'",
  });
  pgm.addConstraint("collection_items", "collection_items_years_check", {
    check:
      "production_start_year IS NULL OR production_end_year IS NULL OR production_start_year <= production_end_year",
  });
  pgm.addConstraint("collection_items", "collection_items_parent_check", {
    check: "parent_item_id IS NULL OR parent_item_id <> id",
  });
  pgm.addConstraint(
    "collection_items",
    "collection_items_required_text_check",
    { check: "length(trim(record_code)) > 0 AND length(trim(title)) > 0" },
  );
  pgm.createIndex("collection_items", "collection_id");
  pgm.createIndex("collection_items", "category_id");
  pgm.createIndex("collection_items", "parent_item_id");

  // Publication history is retained when an item returns to draft or is deleted.
  pgm.createTable("collection_item_publication_events", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    collection_item_id: {
      type: "uuid",
      notNull: true,
      references: "collection_items(id)",
      onDelete: "RESTRICT",
    },
    previous_status: { type: "text", notNull: true },
    publication_status: { type: "text", notNull: true },
    changed_by: {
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
  });
  pgm.createIndex("collection_item_publication_events", "collection_item_id");
}
