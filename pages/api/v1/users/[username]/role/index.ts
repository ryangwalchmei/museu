import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import userRole from "models/user-role";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("assign:roles"), getHandler);
router.patch(controller.canRequest("assign:roles"), patchHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  const userFound = await userRole.findOneByUsername(
    request.query.username as string,
  );
  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "assign:roles",
    userFound,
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
    "assign:roles",
    request.body,
  );
  const userUpdated = await userRole.update(
    request.query.username as string,
    secureInputValues,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "assign:roles",
    userUpdated,
  );
  return response.status(200).json(secureOutputValues);
}
