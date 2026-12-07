import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import entryItem from "models/core/entry-item";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.post(controller.canRequest("void:entry_items"), postHandler);

export default router.handler(controller.errorHandlers);

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const entry = await entryItem.invalidate(
    request.query.id as string,
    request.body?.reason,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "void:entry_items",
    entry,
  );

  return response.status(200).json(secureOutputValues);
}
