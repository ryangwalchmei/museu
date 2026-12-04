import { randomUUID } from "node:crypto";
import collectionItem, {
  CreateCollectionItemInput,
} from "models/core/collection-item";

async function createCollectionItem(
  props: Partial<CreateCollectionItemInput> = {},
  userId?: string,
) {
  return collectionItem.create(
    { record_code: randomUUID(), title: "Peça de teste", ...props },
    userId,
  );
}

const orchestrator = { createCollectionItem };

export default orchestrator;
