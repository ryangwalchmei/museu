import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import acquisition from "models/core/acquisition";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:acquisitions"), getHandler);
router.post(controller.canRequest("create:acquisitions"), postHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const entries = await acquisition.listAll({
    status: request.query.status as string | undefined,
    method: request.query.method as string | undefined,
    search: request.query.search as string | undefined,
    limit: request.query.limit as string | undefined,
    offset: request.query.offset as string | undefined,
  });

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "read:acquisitions",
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
    "create:acquisitions",
    request.body,
  );
  const created = await acquisition.create(
    input,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    user,
    "create:acquisitions",
    created,
  );

  return response.status(201).json(secureOutputValues);
}
