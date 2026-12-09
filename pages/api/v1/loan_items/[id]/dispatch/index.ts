import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import loanItem from "models/core/loan-item";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.post(controller.canRequest("dispatch:loan_items"), postHandler);

export default router.handler(controller.errorHandlers);

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const entry = await loanItem.dispatch(
    request.query.id as string,
    request.body?.dispatched_at,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "dispatch:loan_items",
    entry,
  );

  return response.status(200).json(secureOutputValues);
}
