import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  // Preserve historical codes, including those belonging to deleted items.
  pgm.sql(`
    LOCK TABLE collection_items IN SHARE ROW EXCLUSIVE MODE;

    CREATE SEQUENCE collection_items_record_code_seq;

    SELECT setval(
      'collection_items_record_code_seq',
      COALESCE(MAX(substring(trim(record_code) FROM 4)::bigint), 0) + 1,
      false
    )
    FROM collection_items
    WHERE lower(trim(record_code)) ~ '^mf-[0-9]{1,18}$';
  `);
}
