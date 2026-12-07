import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import entryItem from "models/core/entry-item";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:entry_items"), getHandler);
router.patch(controller.canRequest("update:entry_items"), patchHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const entry = await entryItem.findOneById(request.query.id as string);

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "read:entry_items",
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
    "update:entry_items",
    request.body,
  );
  const updated = await entryItem.update(
    request.query.id as string,
    input,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    user,
    "update:entry_items",
    updated,
  );

  return response.status(200).json(secureOutputValues);
}
