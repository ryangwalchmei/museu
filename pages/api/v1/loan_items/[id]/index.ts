import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import loanItem from "models/core/loan-item";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:loan_items"), getHandler);
router.patch(controller.canRequest("update:loan_items"), patchHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const entry = await loanItem.findOneById(request.query.id as string);

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "read:loan_items",
    entry,
  );

  return response.status(200).json(secureOutputValues);
}

async function patchHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const user = request.context.user;
  const input = authorization.filterInput(
    user,
    "update:loan_items",
    request.body,
  );
  const updated = await loanItem.update(
    request.query.id as string,
    input,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    user,
    "update:loan_items",
    updated,
  );

  return response.status(200).json(secureOutputValues);
}
