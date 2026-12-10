import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.addColumns("users", {
    role_id: {
      type: "uuid",
      references: "roles(id)",
      onDelete: "RESTRICT",
      default: null,
    },
    excluded_features: {
      type: "text[]",
      notNull: true,
      default: pgm.func("ARRAY[]::text[]"),
    },
  });
  pgm.createIndex("users", "role_id");
  pgm.sql(`
    CREATE FUNCTION effective_user_features(account users) RETURNS text[]
    LANGUAGE sql STABLE AS $$
      SELECT CASE
        WHEN account.role_id IS NULL THEN account.features::text[]
        ELSE
          CASE WHEN 'read:activation_token' = ANY(account.features) THEN ARRAY[]::text[]
          ELSE COALESCE((
            SELECT array_agg(feature ORDER BY position)
            FROM roles, unnest(roles.features) WITH ORDINALITY AS permission(feature, position)
            WHERE roles.id = account.role_id
              AND NOT (feature = ANY(account.excluded_features))
          ), ARRAY[]::text[]) END
          || ARRAY(SELECT feature FROM unnest(account.features) AS feature
            WHERE feature IN ('banned', 'read:activation_token'))
      END;
    $$;
    UPDATE roles SET features = array_append(features, 'assign:roles')
      WHERE code IN ('administrator', 'developer') AND NOT ('assign:roles' = ANY(features));
  `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.sql("DROP FUNCTION effective_user_features(users);");
  pgm.dropColumns("users", ["role_id", "excluded_features"]);
  pgm.sql(
    "UPDATE roles SET features = array_remove(features, 'assign:roles') WHERE code IN ('administrator', 'developer');",
  );
}
