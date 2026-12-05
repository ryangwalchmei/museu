import { randomUUID } from "node:crypto";
import database from "infra/database";
import auditEvent, {
  type RecordAuditEventInput,
  type AuditContext,
} from "models/audit-event";

async function createAuditEvent(
  props: Partial<RecordAuditEventInput> = {},
  context: AuditContext = { actor_type: "system" },
) {
  const client = await database.getNewClient();

  try {
    await client.query("BEGIN");
    const event = await auditEvent.record(
      client,
      {
        entity_type: "collection_items",
        entity_id: randomUUID(),
        action: "create",
        after_data: { title: "Item de auditoria" },
        ...props,
      },
      context,
    );
    await client.query("COMMIT");
    return event;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

const orchestrator = { createAuditEvent };

export default orchestrator;
