import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("item_documents", {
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
    document_id: {
      type: "uuid",
      notNull: true,
      references: "documents(id)",
      onDelete: "RESTRICT",
    },
    relationship_type: { type: "text", notNull: true },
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

  pgm.addConstraint("item_documents", "item_documents_relationship_check", {
    check:
      "relationship_type IN ('provenance','acquisition','conservation','reference','other')",
  });
  pgm.addConstraint("item_documents", "item_documents_deleted_check", {
    check: "(deleted_at IS NULL) = (deleted_by IS NULL)",
  });
  pgm.addConstraint("item_documents", "item_documents_unique", {
    unique: ["item_id", "document_id", "relationship_type"],
  });
  pgm.createIndex("item_documents", "document_id");
}
