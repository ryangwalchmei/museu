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
router.post(controller.canRequest("create:roles"), postHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  const rolesFound = await role.listAll();
  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "read:roles",
    rolesFound,
  );
  return response.status(200).json(secureOutputValues);
}

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  const secureInputValues = authorization.filterInput(
    request.context.user,
    "create:roles",
    request.body,
  );
  const roleCreated = await role.create(
    secureInputValues,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "create:roles",
    roleCreated,
  );
  return response.status(201).json(secureOutputValues);
}
