import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import itemMovement from "models/core/item-movement";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:item_movements"), getHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const entry = await itemMovement.findCurrent(request.query.item_id as string);

  if (entry === null) return response.status(200).json(null);

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "read:item_movements",
    entry,
  );

  return response.status(200).json(secureOutputValues);
}
