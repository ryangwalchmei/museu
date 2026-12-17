import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.addColumn("users", { email_verified_at: { type: "timestamptz" } });
  pgm.createTable("email_change_tokens", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    user_id: {
      type: "uuid",
      notNull: true,
      references: "users(id)",
      onDelete: "CASCADE",
    },
    token_hash: { type: "varchar(64)", notNull: true, unique: true },
    previous_email: { type: "varchar(254)", notNull: true },
    new_email: { type: "varchar(254)", notNull: true },
    expires_at: { type: "timestamptz", notNull: true },
    used_at: { type: "timestamptz" },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("clock_timestamp()"),
    },
  });
  pgm.createIndex("email_change_tokens", ["user_id", "created_at"]);
  pgm.createTable("account_security_attempts", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    user_id: {
      type: "uuid",
      notNull: true,
      references: "users(id)",
      onDelete: "CASCADE",
    },
    action: { type: "varchar(30)", notNull: true },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("clock_timestamp()"),
    },
  });
  pgm.createIndex("account_security_attempts", [
    "user_id",
    "action",
    "created_at",
  ]);
  pgm.sql(
    "CREATE UNIQUE INDEX users_email_lower_unique ON users (lower(email));",
  );
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.sql("DROP INDEX users_email_lower_unique;");
  pgm.dropTable("account_security_attempts");
  pgm.dropTable("email_change_tokens");
  pgm.dropColumn("users", "email_verified_at");
}
