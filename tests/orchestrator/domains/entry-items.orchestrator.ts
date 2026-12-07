import entryItem, { type CreateEntryItemInput } from "models/core/entry-item";
import entryRecords from "./entry-records.orchestrator";
import collectionItems from "./collection-items.orchestrator";
import users from "./users.orchestrator";

async function createEntryItem(
  props: Partial<CreateEntryItemInput> = {},
  userId?: string,
) {
  const actor = userId ?? (await users.createUser()).id;
  return entryItem.create(
    {
      ...props,
      entry_id: props.entry_id ?? (await entryRecords.createEntryRecord()).id,
      item_id:
        props.item_id ?? (await collectionItems.createCollectionItem()).id,
    },
    { actor_type: "user", actor_user_id: actor },
  );
}
const orchestrator = { createEntryItem };
export default orchestrator;
