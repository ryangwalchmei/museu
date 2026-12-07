import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import itemMovement from "models/core/item-movement";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.post(controller.canRequest("supersede:item_movements"), postHandler);

export default router.handler(controller.errorHandlers);

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const entry = await itemMovement.supersede(
    request.query.id as string,
    authorization.filterInput(
      request.context.user,
      "supersede:item_movements",
      request.body,
    ),
    request.body?.justification,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "supersede:item_movements",
    entry,
  );

  return response.status(201).json(secureOutputValues);
}
