import { beforeAll, expect, test } from "@jest/globals";
import { resolve } from "node:path";
import { runner } from "node-pg-migrate";
import database from "infra/database";
import migrator from "models/migrator";
import collectionItem from "models/core/collection-item";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();

  // Apply the schema that existed before automatic record codes.
  const pending = await migrator.listPendingMigrations();
  const count = pending.findIndex((migration) =>
    migration.name.includes("generate-collection-item-record-codes"),
  );
  expect(count).toBeGreaterThan(0);
  const client = await database.getNewClient();

  try {
    await runner({
      dbClient: client,
      dir: resolve("infra", "migrations"),
      direction: "up",
      migrationsTable: "pgmigrations",
      count,
      log: () => {},
    });
  } finally {
    await client.end();
  }
});

test("Preserve historical codes and continue after deleted codes without truncating long numbers", async () => {
  await database.query(`
    INSERT INTO collection_items (record_code, title, deleted_at, accession_status, accession_number)
    VALUES ('ANTIGO/42', 'Registro histórico', NULL, 'accessioned', 'INC-42'),
           ('mf-999999', 'Registro excluído', now(), 'not_accessioned', NULL);
  `);
  const before = await database.query(
    "SELECT * FROM collection_items ORDER BY record_code",
  );

  await orchestrator.runPendingMigrations();

  const after = await database.query(
    "SELECT * FROM collection_items ORDER BY record_code",
  );
  expect(after.rows).toEqual(
    before.rows.map((row) => {
      const item = { ...row };
      delete item.accession_number;
      return item;
    }),
  );
  const columns = await database.query({
    text: "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'collection_items' AND column_name = 'accession_number'",
  });
  expect(columns.rows).toEqual([]);

  const created = await collectionItem.create({
    title: "Primeiro item automático",
  });
  expect(created.record_code).toBe("MF-1000000");

  const updated = await collectionItem.update(before.rows[0].id, {
    title: "Título histórico atualizado",
  });
  expect(updated.record_code).toBe("ANTIGO/42");

  const next = await collectionItem.create({
    title: "Segundo item automático",
  });
  expect(next.record_code).toBe("MF-1000001");
});
