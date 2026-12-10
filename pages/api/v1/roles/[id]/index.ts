import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import role from "models/role";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:roles"), getHandler);
router.patch(controller.canRequest("update:roles"), patchHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  const roleFound = await role.findOneById(request.query.id as string);
  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "read:roles",
    roleFound,
  );
  return response.status(200).json(secureOutputValues);
}

async function patchHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  const secureInputValues = authorization.filterInput(
    request.context.user,
    "update:roles",
    request.body,
  );
  const roleUpdated = await role.update(
    request.query.id as string,
    secureInputValues,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "update:roles",
    roleUpdated,
  );
  return response.status(200).json(secureOutputValues);
}
