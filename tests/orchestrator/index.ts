import auth from "tests/orchestrator/auth.orchestrator";
import categories from "tests/orchestrator/domains/categories.orchestrator";
import collections from "tests/orchestrator/domains/collections.orchestrator";
import users from "tests/orchestrator/domains/users.orchestrator";
import email from "tests/orchestrator/email.orchestrator";
import infra from "tests/orchestrator/infra.orchestrator";
import utils from "tests/orchestrator/utils.orchestrator";

const orchestrator = {
  ...infra,
  ...utils,
  ...users,
  ...auth,
  ...email,
  ...collections,
  ...categories,
};

export default orchestrator;
