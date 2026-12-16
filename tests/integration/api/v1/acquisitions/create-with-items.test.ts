import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import database from "infra/database";
import orchestrator from "tests/orchestrator";
import auditEvent from "models/audit-event";
import acquisitionItem from "models/core/acquisition-item";
import collectionItem from "models/core/collection-item";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

async function post(token: string, items: unknown) {
  return fetch(`${webserver.origin}/api/v1/acquisitions`, {
    method: "POST",
    headers: {
      Cookie: `session_id=${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ method: "donation", items }),
  });
}
async function counts() {
  return (
    await database.query(`SELECT
    (SELECT count(*) FROM acquisitions) AS acquisitions,
    (SELECT count(*) FROM acquisition_items) AS links,
    (SELECT count(*) FROM audit_events WHERE entity_type IN ('acquisitions', 'acquisition_items')) AS events`)
  ).rows[0];
}
const features = ["create:acquisitions", "create:acquisition_items"];

describe("Create acquisition and item links together", () => {
  test("Saves multiple links and audit records without incorporating the items", async () => {
    const { session, user } = await orchestrator.createAuthenticatedUser({
      features,
    });
    const first = await orchestrator.createCollectionItem();
    const second = await orchestrator.createCollectionItem();
    const entry = await orchestrator.createEntryItem({ item_id: first.id });
    const response = await post(session.token, [
      {
        item_id: first.id,
        entry_item_id: entry.id,
        accessioned_on: "2026-12-16",
        notes: " Recebido em caixa ",
      },
      { item_id: second.id },
    ]);
    expect(response.status).toBe(201);
    const saved = await response.json();
    expect(saved.status).toBe("draft");
    const links = await acquisitionItem.listAll({ acquisition_id: saved.id });
    expect(links).toHaveLength(2);
    expect(links.find((link) => link.item_id === first.id)).toMatchObject({
      entry_item_id: entry.id,
      accessioned_on: "2026-12-16",
      notes: "Recebido em caixa",
      created_by: user.id,
      updated_by: user.id,
    });
    expect(links.find((link) => link.item_id === second.id)).toMatchObject({
      entry_item_id: null,
      accessioned_on: null,
      notes: null,
    });
    for (const item of [first, second])
      expect((await collectionItem.findOneById(item.id)).accession_status).toBe(
        "not_accessioned",
      );
    const events = await auditEvent.listAll({
      request_id: response.headers.get("x-request-id")!,
    });
    expect(events).toHaveLength(3);
    expect(
      events.every(
        (event) => event.action === "create" && event.actor_user_id === user.id,
      ),
    ).toBe(true);
  });

  test("Rejects links without the separate linking permission and creates nothing", async () => {
    const { session } = await orchestrator.createAuthenticatedUser({
      features: ["create:acquisitions"],
    });
    const item = await orchestrator.createCollectionItem();
    const before = await counts();
    const response = await post(session.token, [{ item_id: item.id }]);
    expect(response.status).toBe(403);
    expect(await counts()).toEqual(before);
    const empty = await post(session.token, []);
    expect(empty.status).toBe(201);
  });

  test("Rolls back the draft, earlier valid links and audit records if a later item is invalid", async () => {
    const { session } = await orchestrator.createAuthenticatedUser({
      features,
    });
    const item = await orchestrator.createCollectionItem();
    const before = await counts();
    const response = await post(session.token, [
      { item_id: item.id },
      { item_id: "ffffffff-ffff-4fff-8fff-ffffffffffff" },
    ]);
    expect(response.status).toBe(400);
    expect(await counts()).toEqual(before);
  });

  test("Rejects a duplicate item even with different UUID casing", async () => {
    const { session } = await orchestrator.createAuthenticatedUser({
      features,
    });
    const item = await orchestrator.createCollectionItem();
    const before = await counts();
    expect(
      (
        await post(session.token, [
          { item_id: item.id },
          { item_id: item.id.toUpperCase() },
        ])
      ).status,
    ).toBe(400);
    expect(await counts()).toEqual(before);
  });

  test("Rejects an entry link belonging to another item", async () => {
    const { session } = await orchestrator.createAuthenticatedUser({
      features,
    });
    const item = await orchestrator.createCollectionItem();
    const entry = await orchestrator.createEntryItem();
    const before = await counts();
    expect(
      (
        await post(session.token, [
          { item_id: item.id, entry_item_id: entry.id },
        ])
      ).status,
    ).toBe(400);
    expect(await counts()).toEqual(before);
  });

  test.each(["inactive", "accessioned", "deleted"])(
    "Rejects an %s catalogue item",
    async (state) => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features,
      });
      const item = await orchestrator.createCollectionItem();
      const assignment = {
        inactive: "is_active=false",
        accessioned: "accession_status='accessioned'",
        deleted: "deleted_at=now()",
      }[state]!;
      await database.query({
        text: `UPDATE collection_items SET ${assignment} WHERE id=$1`,
        values: [item.id],
      });
      const before = await counts();
      expect((await post(session.token, [{ item_id: item.id }])).status).toBe(
        400,
      );
      expect(await counts()).toEqual(before);
    },
  );

  test.each([
    ["non-array", {}],
    ["null", null],
    ["null entry", [null]],
    ["missing item", [{}]],
    [
      "too many",
      Array.from({ length: 101 }, () => ({
        item_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      })),
    ],
    [
      "forged parent",
      [
        {
          item_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          acquisition_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        },
      ],
    ],
    [
      "forged author",
      [
        {
          item_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          created_by: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        },
      ],
    ],
    [
      "invalid date",
      [
        {
          item_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          accessioned_on: "2026-02-30",
        },
      ],
    ],
  ])("Rejects malformed batch: %s", async (_label, items) => {
    const { session } = await orchestrator.createAuthenticatedUser({
      features,
    });
    const before = await counts();
    expect((await post(session.token, items)).status).toBe(400);
    expect(await counts()).toEqual(before);
  });
});
