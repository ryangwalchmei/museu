import exhibition, { type CreateExhibitionInput } from "models/core/exhibition";
import users from "./users.orchestrator";

async function createExhibition(
  props: Partial<CreateExhibitionInput> = {},
  userId?: string,
) {
  const actor = userId ?? (await users.createUser()).id;
  return exhibition.create(
    { title: "Exposição de teste", exhibition_type: "temporary", ...props },
    { actor_type: "user", actor_user_id: actor },
  );
}

const orchestrator = { createExhibition };
export default orchestrator;
