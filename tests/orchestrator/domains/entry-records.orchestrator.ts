import entryRecord, {
  type CreateEntryRecordInput,
} from "models/core/entry-record";

async function createEntryRecord(props: Partial<CreateEntryRecordInput> = {}) {
  return entryRecord.create({
    title: "Entrada de teste",
    entry_reason: "donation_offer",
    ...props,
  });
}

const orchestrator = { createEntryRecord };
export default orchestrator;
