import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import itemIdentifier from "models/core/item-identifier";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:item_identifiers"), getHandler);
router.post(controller.canRequest("create:item_identifiers"), postHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");

  const found = await itemIdentifier.listAll({
    item_id: request.query.item_id as string | undefined,
    identifier_type: request.query.identifier_type as string | undefined,
    search: request.query.search as string | undefined,
  });

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "read:item_identifiers",
    found,
  );

  return response.status(200).json(secureOutputValues);
}

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const input = authorization.filterInput(
    user,
    "create:item_identifiers",
    request.body,
  );
  const created = await itemIdentifier.create(
    input,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    user,
    "create:item_identifiers",
    created,
  );

  return response.status(201).json(secureOutputValues);
}
