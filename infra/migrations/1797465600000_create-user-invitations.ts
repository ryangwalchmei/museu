import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.createTable("user_invitations", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    email: { type: "varchar(254)", notNull: true },
    role_id: {
      type: "uuid",
      notNull: true,
      references: "roles(id)",
      onDelete: "RESTRICT",
    },
    invited_features: { type: "text[]", notNull: true },
    invited_by: {
      type: "uuid",
      notNull: true,
      references: "users(id)",
      onDelete: "RESTRICT",
    },
    token_hash: { type: "varchar(64)", notNull: true, unique: true },
    expires_at: { type: "timestamptz", notNull: true },
    last_sent_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
    send_count: { type: "integer", notNull: true, default: 1 },
    attempts: { type: "integer", notNull: true, default: 0 },
    accepted_at: { type: "timestamptz" },
    accepted_user_id: {
      type: "uuid",
      references: "users(id)",
      onDelete: "RESTRICT",
    },
    revoked_at: { type: "timestamptz" },
    revoked_by: { type: "uuid", references: "users(id)", onDelete: "RESTRICT" },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });
  pgm.sql(`CREATE UNIQUE INDEX user_invitations_pending_email_unique
    ON user_invitations (lower(email)) WHERE accepted_at IS NULL AND revoked_at IS NULL;`);
  pgm.createIndex("user_invitations", ["invited_by", "last_sent_at"]);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropTable("user_invitations");
}
