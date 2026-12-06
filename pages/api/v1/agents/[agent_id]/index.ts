import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import { NotFoundError } from "infra/errors";
import authorization from "models/authorization";
import agent from "models/core/agent";
import { User } from "models/user/types";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:agents"), getHandler);
router.patch(controller.canRequest("update:agents"), patchHandler);
router.delete(controller.canRequest("delete:agents"), deleteHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  const user = request.context.user;
  const agentId = request.query.agent_id as string;

  const agentFound = await agent.findOneById(agentId);

  if (!agentFound) {
    throw new NotFoundError({
      message: "Agente não encontrado.",
      action: "Verifique se o identificador do agente está correto.",
    });
  }

  const secureOutputValues = authorization.filterOutput(
    user,
    "read:agents",
    agentFound,
  );

  return response.status(200).json(secureOutputValues);
}

async function patchHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const agentId = request.query.agent_id as string;

  const secureInputValues = authorization.filterInput(
    user,
    "update:agents",
    request.body,
  );

  const agentUpdated = await agent.update(
    agentId,
    secureInputValues,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    user,
    "update:agents",
    agentUpdated,
  );

  return response.status(200).json(secureOutputValues);
}

async function deleteHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user as User;
  const agentId = request.query.agent_id as string;

  await agent.softDelete(agentId, user.id, auditContext(request, response));

  return response.status(204).end();
}
