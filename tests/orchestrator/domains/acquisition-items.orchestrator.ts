import acquisitionItem, {
  type CreateAcquisitionItemInput,
} from "models/core/acquisition-item";
import acquisitions from "./acquisitions.orchestrator";
import collectionItems from "./collection-items.orchestrator";
import users from "./users.orchestrator";

async function createAcquisitionItem(
  props: Partial<CreateAcquisitionItemInput> = {},
  userId?: string,
) {
  const actor = userId ?? (await users.createUser()).id;
  return acquisitionItem.create(
    {
      ...props,
      acquisition_id:
        props.acquisition_id ??
        (await acquisitions.createAcquisition({}, actor)).id,
      item_id:
        props.item_id ?? (await collectionItems.createCollectionItem()).id,
    },
    { actor_type: "user", actor_user_id: actor },
  );
}
const orchestrator = { createAcquisitionItem };
export default orchestrator;
