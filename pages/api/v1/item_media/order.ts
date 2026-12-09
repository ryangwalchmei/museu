import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import itemMedia from "models/core/item-media";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);
router.patch(controller.canRequest("update:item_media"), patchHandler);

export default router.handler(controller.errorHandlers);

async function patchHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const ordered = await itemMedia.reorder(
    {
      item_id: request.body?.item_id,
      ids: request.body?.ids,
    },
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "update:item_media",
    ordered,
  );
  return response.status(200).json(secureOutputValues);
}
