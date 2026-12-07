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
router.patch(controller.canRequest("update:acquisitions"), patchHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const entry = await acquisition.findOneById(request.query.id as string);

  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "read:acquisitions",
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
    "update:acquisitions",
    request.body,
  );
  const updated = await acquisition.update(
    request.query.id as string,
    input,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    user,
    "update:acquisitions",
    updated,
  );

  return response.status(200).json(secureOutputValues);
}
