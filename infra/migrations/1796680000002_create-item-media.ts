import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("item_media", {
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
    media_asset_id: {
      type: "uuid",
      notNull: true,
      references: "media(id)",
      onDelete: "RESTRICT",
    },
    caption: { type: "text" },
    alt_text: { type: "text" },
    position: { type: "integer", notNull: true, default: 0 },
    is_cover: { type: "boolean", notNull: true, default: false },
    is_public: { type: "boolean", notNull: true, default: false },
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

  pgm.addConstraint("item_media", "item_media_position_check", {
    check: "position >= 0",
  });
  pgm.createIndex("item_media", ["item_id", "position", "created_at", "id"]);
  pgm.createIndex("item_media", "media_asset_id");
  pgm.sql(`
    CREATE UNIQUE INDEX item_media_active_unique ON item_media (item_id, media_asset_id) WHERE deleted_at IS NULL;
    CREATE UNIQUE INDEX item_media_cover_unique ON item_media (item_id) WHERE deleted_at IS NULL AND is_cover;
  `);
}
