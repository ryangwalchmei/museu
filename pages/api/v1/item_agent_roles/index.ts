import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import itemAgentRole from "models/core/item-agent-role";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:item_agent_roles"), getHandler);
router.post(controller.canRequest("create:item_agent_roles"), postHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");

  const found = await itemAgentRole.listAll({
    item_id: request.query.item_id as string | undefined,
    agent_id: request.query.agent_id as string | undefined,
    role: request.query.role as string | undefined,
  });

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "read:item_agent_roles",
    found,
  );

  return response.status(200).json(secureOutputValues);
}

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const input = authorization.filterInput(
    user,
    "create:item_agent_roles",
    request.body,
  );
  const created = await itemAgentRole.create(
    input,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    user,
    "create:item_agent_roles",
    created,
  );

  return response.status(201).json(secureOutputValues);
}
