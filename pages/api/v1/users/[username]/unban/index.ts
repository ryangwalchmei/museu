import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import user from "models/user";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.post(controller.canRequest("unban:user"), postHandler);

export default router.handler(controller.errorHandlers);

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  const userTryingToUnban = request.context.user;
  const { username } = request.query;

  const unbannedUser = await user.unban(
    username as string,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    userTryingToUnban,
    "unban:user",
    unbannedUser,
  );

  return response.status(200).json(secureOutputValues);
}
