import { ForbiddenError } from "infra/errors";
import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import itemMedia from "models/core/item-media";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);
router.get(getHandler);
router.post(controller.canRequest("create:item_media"), postHandler);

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

  const found = await itemMedia.listAll({
    item_id: request.query.item_id as string | undefined,
    media_asset_id: request.query.media_asset_id as string | undefined,
    publicOnly: !canReadAll,
  });
  const secureOutputValues = authorization.filterOutput(user, feature, found);

  return response.status(200).json(secureOutputValues);
}

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const input = authorization.filterInput(
    user,
    "create:item_media",
    request.body,
  );
  const created = await itemMedia.create(
    input,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    user,
    "create:item_media",
    created,
  );

  return response.status(201).json(secureOutputValues);
}
