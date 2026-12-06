import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import { ForbiddenError, NotFoundError } from "infra/errors";
import authorization from "models/authorization";
import material from "models/core/material";
import { User } from "models/user/types";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);
router.get(getHandler);
router.patch(controller.canRequest("update:materials"), patchHandler);
router.delete(controller.canRequest("delete:materials"), deleteHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const materialId = request.query.material_id as string;

  const canReadAll = authorization.can(user, "read:materials");
  const feature = canReadAll ? "read:materials" : "read:materials:public";

  if (!authorization.can(user, feature)) {
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: `Verifique se seu usuário possui a feature "${feature}".`,
    });
  }

  const materialFound = await material.findOneById(materialId);

  if (!canReadAll && !materialFound.is_active) {
    throw new NotFoundError({
      message: "Material não encontrado.",
      action: "Verifique se o identificador do material está correto.",
    });
  }

  const secureOutputValues = authorization.filterOutput(
    user,
    feature,
    materialFound,
  );

  return response.status(200).json(secureOutputValues);
}

async function patchHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const materialId = request.query.material_id as string;

  const secureInputValues = authorization.filterInput(
    user,
    "update:materials",
    request.body,
  );

  const materialUpdated = await material.update(
    materialId,
    secureInputValues,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    user,
    "update:materials",
    materialUpdated,
  );

  return response.status(200).json(secureOutputValues);
}

async function deleteHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user as User;
  const materialId = request.query.material_id as string;

  await material.softDelete(
    materialId,
    user.id,
    auditContext(request, response),
  );

  return response.status(204).end();
}
