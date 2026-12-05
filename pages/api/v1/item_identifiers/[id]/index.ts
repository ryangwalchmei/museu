import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import itemIdentifier from "models/core/item-identifier";
import type { User } from "models/user/types";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:item_identifiers"), getHandler);
router.patch(controller.canRequest("update:item_identifiers"), patchHandler);
router.delete(controller.canRequest("delete:item_identifiers"), deleteHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");

  const found = await itemIdentifier.findOneById(request.query.id as string);
  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "read:item_identifiers",
    found,
  );

  return response.status(200).json(secureOutputValues);
}

async function patchHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const input = authorization.filterInput(
    user,
    "update:item_identifiers",
    request.body,
  );
  const updated = await itemIdentifier.update(
    request.query.id as string,
    input,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    user,
    "update:item_identifiers",
    updated,
  );

  return response.status(200).json(secureOutputValues);
}

async function deleteHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  await itemIdentifier.softDelete(
    request.query.id as string,
    (request.context.user as User).id,
    request.body?.reason,
    auditContext(request, response),
  );

  return response.status(204).end();
}
