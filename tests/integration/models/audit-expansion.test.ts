import { beforeAll, expect, test } from "@jest/globals";
import database from "infra/database";
import auditEvent from "models/audit-event";
import userModel from "models/user";
import orchestrator from "tests/orchestrator";
import agent from "models/core/agent";
import category from "models/core/category";
import collection from "models/core/collection";
import location from "models/core/location";
import material from "models/core/material";
import document from "models/core/document";
import media from "models/core/media";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

test("Roll back changes in every new module when audit insertion fails", async () => {
  const { user } = await orchestrator.createAuthenticatedUser({ features: [] });
  const context = {
    actor_type: "user" as const,
    actor_user_id: user.id,
    reason: "Correção de cadastro",
  };
  const agentRecord = await orchestrator.createAnAgent();
  const categoryRecord = await orchestrator.createACategory();
  const collectionRecord = await orchestrator.createACollection();
  const locationRecord = await orchestrator.createALocation();
  const materialRecord = await orchestrator.createAMaterial();
  const documentRecord = await orchestrator.createDocument();
  const mediaRecord = await orchestrator.createMedia();
  const initialEvents = await database.query(
    "SELECT count(*)::integer AS count FROM audit_events",
  );
  await database.query(`CREATE FUNCTION reject_expansion_audit() RETURNS trigger AS $$
    BEGIN RAISE EXCEPTION 'Audit unavailable'; END;
    $$ LANGUAGE plpgsql;
    CREATE TRIGGER reject_expansion_audit BEFORE INSERT ON audit_events
    FOR EACH ROW EXECUTE FUNCTION reject_expansion_audit();`);
  try {
    await expect(
      agent.update(agentRecord.id, { name: "Não persistir" }, context),
    ).rejects.toThrow("Audit unavailable");
    await expect(
      category.update(categoryRecord.id, { name: "Não persistir" }, context),
    ).rejects.toThrow("Audit unavailable");
    await expect(
      collection.update(
        collectionRecord.id,
        { name: "Não persistir" },
        context,
      ),
    ).rejects.toThrow("Audit unavailable");
    await expect(
      location.update(locationRecord.id, { name: "Não persistir" }, context),
    ).rejects.toThrow("Audit unavailable");
    await expect(
      material.update(materialRecord.id, { name: "Não persistir" }, context),
    ).rejects.toThrow("Audit unavailable");
    await expect(
      document.update(documentRecord.id, { title: "Não persistir" }, context),
    ).rejects.toThrow("Audit unavailable");
    await expect(
      media.update(mediaRecord.id, { credit_line: "Não persistir" }, context),
    ).rejects.toThrow("Audit unavailable");
    await expect(
      material.create({ name: "Não persistir" }, context),
    ).rejects.toThrow("Audit unavailable");
    await expect(
      document.softDelete(documentRecord.id, user.id, context),
    ).rejects.toThrow("Audit unavailable");
    await expect(
      userModel.update(
        user.username,
        { features: ["read:audit_events"] } as never,
        context,
      ),
    ).rejects.toThrow("Audit unavailable");
  } finally {
    await database.query(
      "DROP TRIGGER reject_expansion_audit ON audit_events; DROP FUNCTION reject_expansion_audit()",
    );
  }
  expect(await agent.findOneById(agentRecord.id)).toEqual(agentRecord);
  expect(await category.findOneById(categoryRecord.id)).toEqual(categoryRecord);
  expect(await collection.findOneById(collectionRecord.id)).toEqual(
    collectionRecord,
  );
  expect(await location.findOneById(locationRecord.id)).toEqual(locationRecord);
  expect(await material.findOneById(materialRecord.id)).toEqual(materialRecord);
  expect(await document.findOneById(documentRecord.id)).toEqual(documentRecord);
  expect(await media.findOneById(mediaRecord.id)).toEqual(mediaRecord);
  expect((await userModel.findOneById(user.id)).features).toEqual(
    user.features,
  );
  expect(
    (
      await database.query(
        "SELECT count(*)::integer AS count FROM audit_events",
      )
    ).rows,
  ).toEqual(initialEvents.rows);
});

test("Keep contact information, notes and storage paths out of snapshots", async () => {
  const person = await orchestrator.createAnAgent({
    email: "private@example.com",
    phone: "123456789",
    address: "Private address",
    internal_notes: "Secret",
  });
  const events = await auditEvent.listAll({
    entity_type: "agents",
    entity_id: person.id,
  });
  expect(events).toHaveLength(1);
  expect(events[0].after_data).not.toHaveProperty("email");
  expect(events[0].after_data).not.toHaveProperty("phone");
  expect(events[0].after_data).not.toHaveProperty("address");
  expect(events[0].after_data).not.toHaveProperty("internal_notes");
});

test("Record system permission changes and ignore unchanged permission sets", async () => {
  const target = await orchestrator.createUser();
  await userModel.setFeatures(target.id, ["read:audit_events"]);
  await userModel.addFeatures(target.id, ["read:materials"]);
  await userModel.setFeatures(target.id, [
    "read:materials",
    "read:audit_events",
  ]);
  const events = await auditEvent.listAll({
    entity_type: "users",
    entity_id: target.id,
  });
  expect(events).toHaveLength(2);
  expect(events[0].actor_type).toBe("system");
  expect(events[0].before_data).toEqual({
    id: target.id,
    username: target.username,
    features: ["read:audit_events"],
    role_id: null,
    excluded_features: [],
    additional_features: [],
    banned_at: null,
    banned_by: null,
  });
  expect(events[0].after_data).toEqual({
    id: target.id,
    username: target.username,
    features: ["read:audit_events", "read:materials"],
    role_id: null,
    excluded_features: [],
    additional_features: [],
    banned_at: null,
    banned_by: null,
  });
});
