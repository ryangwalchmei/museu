import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import itemMovement from "models/core/item-movement";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:item_movements"), getHandler);
router.post(controller.canRequest("create:item_movements"), postHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const entries = await itemMovement.listAll({
    item_id: request.query.item_id as string | undefined,
    include_voided: request.query.include_voided as string | undefined,
  });

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "read:item_movements",
    entries,
  );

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
    "create:item_movements",
    request.body,
  );
  const created = await itemMovement.create(
    input,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    user,
    "create:item_movements",
    created,
  );

  return response.status(201).json(secureOutputValues);
}
