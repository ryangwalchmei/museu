import itemMedia, { type CreateItemMediaInput } from "models/core/item-media";
import collectionItems from "./collection-items.orchestrator";
import media from "./media.orchestrator";

async function createItemMedia(props: Partial<CreateItemMediaInput> = {}) {
  return itemMedia.create({
    ...props,
    item_id: props.item_id ?? (await collectionItems.createCollectionItem()).id,
    media_asset_id: props.media_asset_id ?? (await media.createMedia()).id,
  });
}

const orchestrator = { createItemMedia };

export default orchestrator;
