import type { Client } from "pg";
import { ConflictError } from "infra/errors";

// Access changes share one short transaction lock so concurrent demotions cannot remove all managers.
export async function lockAccessChanges(client: Client) {
  await client.query("SELECT pg_advisory_xact_lock(794201, 1);");
}

export async function countAccessManagers(client: Client) {
  const results = await client.query<{ count: string }>({
    text: `
      SELECT
        count(*)
      FROM
        users
      WHERE
        banned_at IS NULL AND deactivated_at IS NULL
        AND NOT ('banned' = ANY(features))
        AND NOT ('read:activation_token' = ANY(features))
        AND effective_user_features(users) @> ARRAY['dev', 'create:session', 'read:session']::text[]
        AND (effective_user_features(users) @> ARRAY['assign:roles', 'read:roles', 'update:roles']::text[]
          OR (role_id IS NULL AND effective_user_features(users) @> ARRAY['update:user', 'update:user:others']::text[]))
      ;`,
    values: [],
  });

  return Number(results.rows[0].count);
}

export async function ensureAccessManagerRemains(
  client: Client,
  previousCount: number,
) {
  if (previousCount === 0) {
    return;
  }

  const currentCount = await countAccessManagers(client);

  if (currentCount === 0) {
    throw new ConflictError({
      message:
        "Não é permitido remover o último desenvolvedor com acesso ao gerenciamento.",
      action: "Habilite outro desenvolvedor antes de realizar esta alteração.",
    });
  }
}
