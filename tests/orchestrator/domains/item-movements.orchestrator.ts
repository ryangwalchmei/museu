import itemMovement, {
  type CreateItemMovementInput,
} from "models/core/item-movement";
import collectionItems from "./collection-items.orchestrator";
import locations from "./locations.orchestrator";
import users from "./users.orchestrator";

async function createItemMovement(
  props: Partial<CreateItemMovementInput> = {},
  userId?: string,
) {
  const actor = userId ?? (await users.createUser()).id;
  return itemMovement.create(
    {
      moved_at: new Date(Date.now() - 1000).toISOString(),
      reason: "Transferência para guarda",
      ...props,
      item_id:
        props.item_id ?? (await collectionItems.createCollectionItem()).id,
      to_location_id:
        props.to_location_id ?? (await locations.createALocation()).id,
    },
    { actor_type: "user", actor_user_id: actor },
  );
}

const orchestrator = { createItemMovement };
export default orchestrator;
