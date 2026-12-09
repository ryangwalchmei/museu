import loan, { type CreateLoanInput } from "models/core/loan";
import users from "./users.orchestrator";
import agents from "./agent.orchestrator";

async function createLoan(
  props: Partial<CreateLoanInput> = {},
  userId?: string,
) {
  const actor = userId ?? (await users.createUser()).id;
  const counterparty =
    props.counterparty_agent_id ?? (await agents.createAnAgent()).id;
  return loan.create(
    {
      direction: "outgoing",
      purpose: "Empréstimo para exposição",
      ...props,
      counterparty_agent_id: counterparty,
    },
    { actor_type: "user", actor_user_id: actor },
  );
}

const orchestrator = { createLoan };
export default orchestrator;
