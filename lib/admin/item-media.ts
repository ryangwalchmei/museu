import type { ItemMedia } from "models/core/item-media";
export type ItemMediaRecord = Omit<
  ItemMedia,
  "created_at" | "updated_at" | "deleted_at"
> & { created_at: string; updated_at: string; deleted_at: string | null };

export function isItemMedia(value: unknown): value is ItemMediaRecord {
  if (!value || typeof value !== "object") return false;
  const row = value as ItemMediaRecord;
  return (
    [row.id, row.item_id, row.media_asset_id].every(
      (value) => typeof value === "string",
    ) &&
    [row.caption, row.alt_text].every(
      (value) => value === null || typeof value === "string",
    ) &&
    Number.isInteger(row.position) &&
    row.position >= 0 &&
    typeof row.is_cover === "boolean" &&
    typeof row.is_public === "boolean"
  );
}
