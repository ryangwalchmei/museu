import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import invitation from "models/user-invitation";
import authorization from "models/authorization";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.post(
  controller.canRequest("create:user"),
  controller.canRequest("assign:roles"),
  postHandler,
);
export default router.handler(controller.errorHandlers);

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const result = await invitation.resend(
    request.query.id as string,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    request.context.user,
    "create:user",
    result,
  );
  return response.status(200).json(secureOutputValues);
}
