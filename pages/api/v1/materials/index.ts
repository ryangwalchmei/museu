import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import { ForbiddenError, ValidationError } from "infra/errors";
import authorization from "models/authorization";
import material from "models/core/material";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);
router.get(getHandler);
router.post(controller.canRequest("create:materials"), postHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;

  const canReadAll = authorization.can(user, "read:materials");
  const feature = canReadAll ? "read:materials" : "read:materials:public";

  if (!authorization.can(user, feature)) {
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: `Verifique se seu usuário possui a feature "${feature}".`,
    });
  }

  const { search, include_inactive } = request.query;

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
      message: "Filtro de materiales inativos é inválido.",
      action: "Informe true ou false para include_inactive.",
    });
  }

  const materialsFound = await material.listAll({
    includeInactive: canReadAll && include_inactive !== "false",
    search,
  });

  const secureOutputValues = authorization.filterOutput(
    user,
    feature,
    materialsFound,
  );

  return response.status(200).json(secureOutputValues);
}

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;

  if (!authorization.can(user, "create:materials")) {
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: 'Verifique se seu usuário possui a feature "create:materials".',
    });
  }

  const secureInputValues = authorization.filterInput(
    user,
    "create:materials",
    request.body,
  );

  const materialCreated = await material.create(
    secureInputValues,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    user,
    "create:materials",
    materialCreated,
  );

  return response.status(201).json(secureOutputValues);
}
