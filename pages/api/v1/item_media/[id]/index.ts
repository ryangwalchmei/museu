import { ForbiddenError } from "infra/errors";
import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import itemMedia from "models/core/item-media";
import type { User } from "models/user/types";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);
router.get(getHandler);
router.patch(controller.canRequest("update:item_media"), patchHandler);
router.delete(controller.canRequest("delete:item_media"), deleteHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");

  const user = request.context.user;
  const canReadAll = authorization.can(user, "read:item_media");
  const feature = canReadAll ? "read:item_media" : "read:item_media:public";
  if (!authorization.can(user, feature))
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: `Verifique se seu usuário possui a feature "${feature}".`,
    });

  const found = await itemMedia.findOneById(
    request.query.id as string,
    !canReadAll,
  );
  const secureOutputValues = authorization.filterOutput(user, feature, found);

  return response.status(200).json(secureOutputValues);
}

async function patchHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const input = authorization.filterInput(
    user,
    "update:item_media",
    request.body,
  );
  const updated = await itemMedia.update(
    request.query.id as string,
    input,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    user,
    "update:item_media",
    updated,
  );

  return response.status(200).json(secureOutputValues);
}

async function deleteHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  await itemMedia.softDelete(
    request.query.id as string,
    (request.context.user as User).id,
    request.body?.reason,
    auditContext(request, response),
  );

  return response.status(204).end();
}
