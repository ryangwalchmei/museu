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
router.post(controller.canRequest("create:loan_items"), postHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const entries = await loanItem.listAll({
    loan_id: request.query.loan_id as string | undefined,
    item_id: request.query.item_id as string | undefined,
    include_voided: request.query.include_voided as string | undefined,
  });

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "read:loan_items",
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
    "create:loan_items",
    request.body,
  );
  const created = await loanItem.create(input, auditContext(request, response));
  const secureOutputValues = authorization.filterOutput(
    user,
    "create:loan_items",
    created,
  );

  return response.status(201).json(secureOutputValues);
}
