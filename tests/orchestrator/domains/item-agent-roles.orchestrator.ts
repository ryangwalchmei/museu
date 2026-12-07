import itemAgentRole, {
  type CreateItemAgentRoleInput,
} from "models/core/item-agent-role";
import collectionItems from "./collection-items.orchestrator";
import agents from "./agent.orchestrator";

async function createItemAgentRole(
  props: Partial<CreateItemAgentRoleInput> = {},
) {
  return itemAgentRole.create({
    role: "creator",
    attribution_status: "confirmed",
    ...props,
    item_id: props.item_id ?? (await collectionItems.createCollectionItem()).id,
    agent_id: props.agent_id ?? (await agents.createAnAgent()).id,
  });
}

const orchestrator = { createItemAgentRole };

export default orchestrator;
