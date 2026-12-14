import { randomUUID } from "node:crypto";
import invitation from "models/user-invitation";
import orchestrator from "tests/orchestrator";

async function createUserInvitation(
  features = ["create:session", "read:session"],
) {
  const role = await orchestrator.createRole({ features });
  const actor = await orchestrator.createAuthenticatedUser({
    features: ["create:user", "assign:roles", ...features],
  });
  const created = await invitation.create(
    { email: `${randomUUID()}@example.com`, role_id: role.id },
    { actor_type: "user", actor_user_id: actor.user.id },
  );
  const email = await orchestrator.getLastEmail();
  const token = email.text.match(/#token=([a-f0-9]{64})/)[1] as string;
  return { invitation: created, token, role, actor };
}

const userInvitations = { createUserInvitation };

export default userInvitations;
