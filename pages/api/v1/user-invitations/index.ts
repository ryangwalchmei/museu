import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import invitation from "models/user-invitation";
import authorization from "models/authorization";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.use((_request, response, next) => {
  response.setHeader("Cache-Control", "private, no-store");
  return next();
});
router.get(
  controller.canRequest("create:user"),
  controller.canRequest("assign:roles"),
  getHandler,
);
router.post(
  controller.canRequest("create:user"),
  controller.canRequest("assign:roles"),
  postHandler,
);
export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const result = await invitation.listAll(
    auditContext(request, response),
    request.query,
  );
  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "create:user",
    result,
  );
  return response.status(200).json(secureOutputValues);
}

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const secureInputValues = authorization.filterInput(
    request.context.user,
    "create:user",
    request.body,
  );
  const result = await invitation.create(
    secureInputValues,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "create:user",
    result,
  );
  return response.status(201).json(secureOutputValues);
}
