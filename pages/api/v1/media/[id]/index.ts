import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import { ForbiddenError, NotFoundError } from "infra/errors";
import authorization from "models/authorization";
import media from "models/core/media";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(getHandler);
router.patch(controller.canRequest("update:media"), patchHandler);
router.delete(controller.canRequest("delete:media"), deleteHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");

  const user = request.context.user;
  const canReadAll = authorization.can(user, "read:media");
  const feature = canReadAll ? "read:media" : "read:media:public";

  if (!authorization.can(user, feature)) {
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: `Verifique se seu usuário possui a feature "${feature}".`,
    });
  }

  const found = await media.findOneById(request.query.id as string);

  if (!canReadAll && !found.publication_allowed) {
    throw new NotFoundError({
      message: "A mídia informada não foi encontrada.",
    });
  }

  const secureOutputValues = authorization.filterOutput(user, feature, found);

  return response.status(200).json(secureOutputValues);
}

async function patchHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const mediaId = request.query.id as string;

  const secureInputValues = authorization.filterInput(
    user,
    "update:media",
    request.body,
  );

  const updatedMedia = await media.update(
    mediaId,
    secureInputValues,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    user,
    "update:media",
    updatedMedia,
  );

  return response.status(200).json(secureOutputValues);
}

async function deleteHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const mediaId = request.query.id as string;
  await media.softDelete(mediaId, auditContext(request, response));

  return response.status(204).end();
}
