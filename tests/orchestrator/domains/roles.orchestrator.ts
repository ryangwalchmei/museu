import { randomUUID } from "node:crypto";
import role, { type CreateRoleInput } from "models/role";
import orchestrator from "tests/orchestrator";

async function createRole(input: Partial<CreateRoleInput> = {}) {
  const features = input.features ?? [];
  const { user } = await orchestrator.createAuthenticatedUser({
    features: ["create:roles", ...features],
  });
  return role.create(
    { name: `Papel-${randomUUID()}`, features, ...input },
    {
      actor_type: "user",
      actor_user_id: user.id,
      reason: "Preparação do teste",
    },
  );
}

const roles = { createRole };

export default roles;
