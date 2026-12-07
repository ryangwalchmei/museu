import acquisition, {
  type CreateAcquisitionInput,
} from "models/core/acquisition";
import users from "./users.orchestrator";

async function createAcquisition(
  props: Partial<CreateAcquisitionInput> = {},
  userId?: string,
) {
  const actor = userId ?? (await users.createUser()).id;
  return acquisition.create(
    { method: "donation", ...props },
    { actor_type: "user", actor_user_id: actor },
  );
}

const orchestrator = { createAcquisition };
export default orchestrator;
