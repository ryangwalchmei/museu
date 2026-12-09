import { ForbiddenError } from "infra/errors";
import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import exhibition from "models/core/exhibition";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);
router.get(getHandler);
router.post(controller.canRequest("create:exhibitions"), postHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");

  const user = request.context.user;
  const canReadAll = authorization.can(user, "read:exhibitions");
  const feature = canReadAll ? "read:exhibitions" : "read:exhibitions:public";
  if (!authorization.can(user, feature))
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: `Verifique se seu usuário possui a feature "${feature}".`,
    });

  const found = await exhibition.listAll({
    status: request.query.status as string | undefined,
    exhibition_type: request.query.exhibition_type as string | undefined,
    search: request.query.search as string | undefined,
    limit: request.query.limit as string | undefined,
    offset: request.query.offset as string | undefined,
    publicOnly: !canReadAll,
  });
  const secureOutputValues = authorization.filterOutput(user, feature, found);

  return response.status(200).json(secureOutputValues);
}

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const user = request.context.user;
  const input = authorization.filterInput(
    user,
    "create:exhibitions",
    request.body,
  );
  const created = await exhibition.create(
    input,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    user,
    "create:exhibitions",
    created,
  );

  return response.status(201).json(secureOutputValues);
}
