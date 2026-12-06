import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import entryRecord from "models/core/entry-record";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:entry_records"), getHandler);
router.post(controller.canRequest("create:entry_records"), postHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const entries = await entryRecord.listAll({
    status: request.query.status as string | undefined,
    entry_reason: request.query.entry_reason as string | undefined,
    search: request.query.search as string | undefined,
    limit: request.query.limit as string | undefined,
    offset: request.query.offset as string | undefined,
  });

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "read:entry_records",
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
    "create:entry_records",
    request.body,
  );
  const created = await entryRecord.create(
    input,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    user,
    "create:entry_records",
    created,
  );

  return response.status(201).json(secureOutputValues);
}
