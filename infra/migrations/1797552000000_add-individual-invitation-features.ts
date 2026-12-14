import type { ColumnDefinitions, MigrationBuilder } from "node-pg-migrate";

export const shorthands: ColumnDefinitions | undefined = undefined;

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.addColumns("users", {
    additional_features: {
      type: "text[]",
      notNull: true,
      default: pgm.func("ARRAY[]::text[]"),
    },
  });
  pgm.addColumns("user_invitations", {
    additional_features: {
      type: "text[]",
      notNull: true,
      default: pgm.func("ARRAY[]::text[]"),
    },
    excluded_features: {
      type: "text[]",
      notNull: true,
      default: pgm.func("ARRAY[]::text[]"),
    },
  });
  pgm.sql(`
    CREATE OR REPLACE FUNCTION effective_user_features(account users) RETURNS text[]
    LANGUAGE sql STABLE AS $$
      SELECT CASE
        WHEN account.role_id IS NULL THEN account.features::text[]
        ELSE
          CASE WHEN 'read:activation_token' = ANY(account.features) THEN ARRAY[]::text[]
          ELSE COALESCE((
            SELECT array_agg(feature ORDER BY first_position)
            FROM (
              SELECT feature, min(position) AS first_position
              FROM roles,
                unnest(roles.features || account.additional_features) WITH ORDINALITY AS permission(feature, position)
              WHERE roles.id = account.role_id
                AND NOT (feature = ANY(account.excluded_features))
              GROUP BY feature
            ) AS permissions
          ), ARRAY[]::text[]) END
          || ARRAY(SELECT feature FROM unnest(account.features) AS feature
            WHERE feature IN ('banned', 'read:activation_token'))
      END;
    $$;
  `);
}

export async function down(pgm: MigrationBuilder): Promise<void> {
  pgm.sql(`
    CREATE OR REPLACE FUNCTION effective_user_features(account users) RETURNS text[]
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
  `);
  pgm.dropColumns("user_invitations", [
    "additional_features",
    "excluded_features",
  ]);
  pgm.dropColumns("users", ["additional_features"]);
}
