import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import { ValidationError } from "infra/errors";
import authorization from "models/authorization";
import agent, { AGENT_TYPES, type AgentType } from "models/core/agent";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:agents"), getHandler);
router.post(controller.canRequest("create:agents"), postHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  const user = request.context.user;
  const { agent_type, search, include_inactive } = request.query;

  if (
    agent_type !== undefined &&
    (typeof agent_type !== "string" ||
      !AGENT_TYPES.some((type) => type === agent_type))
  ) {
    throw new ValidationError({
      message: "Tipo do agente é inválido.",
      action: "Selecione um tipo de agente válido.",
    });
  }

  if (search !== undefined && typeof search !== "string") {
    throw new ValidationError({
      message: "Termo de pesquisa inválido.",
      action: "Informe um texto válido para pesquisa.",
    });
  }

  if (
    include_inactive !== undefined &&
    include_inactive !== "true" &&
    include_inactive !== "false"
  ) {
    throw new ValidationError({
      message: "Filtro de agentes inativos é inválido.",
      action: "Informe true ou false para include_inactive.",
    });
  }

  const agentsFound = await agent.findAll({
    includeInactive: include_inactive !== "false",
    agentType: agent_type as AgentType | undefined,
    search,
  });

  const secureOutputValues = authorization.filterOutput(
    user,
    "read:agents",
    agentsFound,
  );

  return response.status(200).json(secureOutputValues);
}

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const secureInputValues = authorization.filterInput(
    user,
    "create:agents",
    request.body,
  );

  const agentCreated = await agent.create(
    secureInputValues,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    user,
    "create:agents",
    agentCreated,
  );

  return response.status(201).json(secureOutputValues);
}
