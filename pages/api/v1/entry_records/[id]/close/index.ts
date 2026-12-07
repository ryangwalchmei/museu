import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import entryRecord from "models/core/entry-record";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.post(controller.canRequest("close:entry_records"), postHandler);

export default router.handler(controller.errorHandlers);

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const entry = await entryRecord.close(
    request.query.id as string,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "close:entry_records",
    entry,
  );

  return response.status(200).json(secureOutputValues);
}
