import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import agent from "models/core/agent";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("Agent integrity", () => {
  test("Create an agent without a user account", async () => {
    const created = await agent.create({ name: "Agente histórico" });

    expect(await agent.findOneById(created.id)).toEqual(created);
    const users = await database.query(
      "SELECT count(*)::integer AS count FROM users",
    );
    expect(users.rows[0].count).toBe(0);
  });

  test.each([
    { start_year: 1900, end_year: 1900 },
    { start_year: 1900, end_year: 2000 },
    { start_year: null, end_year: 1900 },
    { start_year: 1900, end_year: null },
    { start_year: null, end_year: null },
  ])("Accept a valid or incomplete year range: %j", async (years) => {
    const created = await agent.create({ name: "Agente histórico", ...years });
    expect(created).toMatchObject(years);
  });

  test.each([
    { start_year: null, end_year: 1800 },
    { start_year: 2100, end_year: null },
    { start_year: 2000, end_year: 2000 },
  ])("Validate the resulting range when updating years: %j", async (years) => {
    const created = await orchestrator.createAnAgent({
      start_year: 1900,
      end_year: 2000,
    });
    const updated = await agent.update(created.id, years);
    expect(updated).toMatchObject(years);
  });
});
