import loanItem, { type CreateLoanItemInput } from "models/core/loan-item";
import loans from "./loans.orchestrator";
import collectionItems from "./collection-items.orchestrator";
import users from "./users.orchestrator";

async function createLoanItem(
  props: Partial<CreateLoanItemInput> = {},
  userId?: string,
) {
  const actor = userId ?? (await users.createUser()).id;
  return loanItem.create(
    {
      ...props,
      loan_id: props.loan_id ?? (await loans.createLoan({}, actor)).id,
      item_id:
        props.item_id ?? (await collectionItems.createCollectionItem()).id,
    },
    { actor_type: "user", actor_user_id: actor },
  );
}

const orchestrator = { createLoanItem };

export default orchestrator;
