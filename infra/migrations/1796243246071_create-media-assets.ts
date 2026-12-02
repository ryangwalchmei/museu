import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("media", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },

    storage_key: {
      type: "text",
      notNull: true,
      unique: true,
    },

    original_filename: {
      type: "text",
      notNull: true,
    },

    media_type: {
      type: "text",
      notNull: true,
    },

    mime_type: {
      type: "varchar(150)",
      notNull: true,
    },

    size_bytes: {
      type: "bigint",
      notNull: true,
    },

    checksum_sha256: {
      type: "char(64)",
      notNull: true,
    },

    width_px: {
      type: "integer",
    },

    height_px: {
      type: "integer",
    },

    duration_seconds: {
      type: "numeric(12,3)",
    },

    creator_agent_id: {
      type: "uuid",
      references: "agents(id)",
      onDelete: "RESTRICT",
    },

    captured_at: {
      type: "timestamptz",
    },

    credit_line: {
      type: "text",
    },

    rights_statement: {
      type: "text",
    },

    license_uri: {
      type: "text",
    },

    publication_allowed: {
      type: "boolean",
      notNull: true,
      default: false,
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
  });

  pgm.addConstraint("media", "media_storage_key_check", {
    check: "length(btrim(storage_key)) > 0",
  });

  pgm.addConstraint("media", "media_original_filename_check", {
    check: "length(btrim(original_filename)) > 0",
  });

  pgm.addConstraint("media", "media_type_check", {
    check: "media_type IN ('image', 'audio', 'video')",
  });

  pgm.addConstraint("media", "media_mime_type_check", {
    check: "mime_type LIKE media_type || '/_%'",
  });

  pgm.addConstraint("media", "media_size_bytes_check", {
    check: "size_bytes > 0",
  });

  pgm.addConstraint("media", "media_checksum_sha256_check", {
    check: "checksum_sha256 ~ '^[a-fA-F0-9]{64}$'",
  });

  pgm.addConstraint("media", "media_width_px_check", {
    check: "width_px > 0",
  });

  pgm.addConstraint("media", "media_height_px_check", {
    check: "height_px > 0",
  });

  pgm.addConstraint("media", "media_duration_seconds_check", {
    check: "duration_seconds >= 0",
  });

  pgm.addConstraint("media", "media_dimensions_type_check", {
    check: `
      media_type IN ('image', 'video')
      OR (
        width_px IS NULL
        AND height_px IS NULL
      )
    `,
  });

  pgm.addConstraint("media", "media_duration_type_check", {
    check: `
      media_type IN ('audio', 'video')
      OR duration_seconds IS NULL
    `,
  });

  pgm.createIndex("media", "creator_agent_id");

  pgm.createIndex("media", "media_type", {
    where: "deleted_at IS NULL",
  });

  pgm.createIndex("media", "checksum_sha256");
}
