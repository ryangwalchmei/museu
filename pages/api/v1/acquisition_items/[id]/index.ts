import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import acquisitionItem from "models/core/acquisition-item";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:acquisition_items"), getHandler);
router.patch(controller.canRequest("update:acquisition_items"), patchHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const entry = await acquisitionItem.findOneById(request.query.id as string);

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "read:acquisition_items",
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
    "update:acquisition_items",
    request.body,
  );
  const updated = await acquisitionItem.update(
    request.query.id as string,
    input,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    user,
    "update:acquisition_items",
    updated,
  );

  return response.status(200).json(secureOutputValues);
}
