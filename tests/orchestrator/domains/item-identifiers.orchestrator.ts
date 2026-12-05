import itemIdentifier, {
  type CreateItemIdentifierInput,
} from "models/core/item-identifier";
import collectionItems from "./collection-items.orchestrator";

async function createItemIdentifier(
  props: Partial<CreateItemIdentifierInput> = {},
) {
  const itemId =
    props.item_id ?? (await collectionItems.createCollectionItem()).id;

  return itemIdentifier.create({
    identifier_type: "Código antigo",
    value: "ANT-001",
    ...props,
    item_id: itemId,
  });
}

const orchestrator = { createItemIdentifier };

export default orchestrator;
