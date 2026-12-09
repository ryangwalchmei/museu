import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import auditContext from "infra/controller/audit";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import user from "models/user";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.post(controller.canRequest("ban:user"), postHandler);

export default router.handler(controller.errorHandlers);

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  const userTryingToBan = request.context.user;
  const { username } = request.query;

  const bannedUser = await user.ban(
    username as string,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    userTryingToBan,
    "ban:user",
    bannedUser,
  );

  return response.status(200).json(secureOutputValues);
}
