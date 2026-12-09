import itemDocument, {
  type CreateItemDocumentInput,
} from "models/core/item-document";
import collectionItems from "./collection-items.orchestrator";
import documents from "./documents.orchestrator";

async function createItemDocument(
  props: Partial<CreateItemDocumentInput> = {},
) {
  return itemDocument.create({
    relationship_type: "reference",
    ...props,
    item_id: props.item_id ?? (await collectionItems.createCollectionItem()).id,
    document_id: props.document_id ?? (await documents.createDocument()).id,
  });
}

const orchestrator = { createItemDocument };

export default orchestrator;
