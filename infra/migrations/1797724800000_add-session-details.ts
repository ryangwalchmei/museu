import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.addColumns("sessions", {
    client_info: { type: "jsonb" },
    display_name: { type: "varchar(80)" },
    last_seen_at: { type: "timestamptz" },
  });
  // Existing sessions retain unknown metadata/activity rather than invented history.
  pgm.createIndex("sessions", ["user_id", "expires_at"]);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.dropIndex("sessions", ["user_id", "expires_at"]);
  pgm.dropColumns("sessions", ["client_info", "display_name", "last_seen_at"]);
}
