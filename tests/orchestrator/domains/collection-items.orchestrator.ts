import collectionItem, {
  CreateCollectionItemInput,
} from "models/core/collection-item";

async function createCollectionItem(
  props: Partial<CreateCollectionItemInput> = {},
  userId?: string,
) {
  return collectionItem.create({ title: "Item de teste", ...props }, userId);
}

const orchestrator = { createCollectionItem };

export default orchestrator;
