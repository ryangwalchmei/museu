import type { MigrationBuilder } from "node-pg-migrate";

export async function up(pgm: MigrationBuilder): Promise<void> {
  pgm.dropConstraint(
    "collection_items",
    "collection_items_accession_number_check",
  );
  pgm.dropIndex("collection_items", "accession_number", {
    name: "collection_items_accession_number_unique",
  });
  pgm.dropColumns("collection_items", "accession_number");
}
