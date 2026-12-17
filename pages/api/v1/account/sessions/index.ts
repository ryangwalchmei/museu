import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import accountRequest from "infra/controller/account";
import type { RequestWithContext } from "infra/controller/types";
import accountSessions from "models/account/sessions";

export default createRouter<RequestWithContext, NextApiResponse>()
  .use(accountRequest)
  .use(controller.injectAnonymousOrUser)
  .use(controller.canRequest("read:session"))
  .get(async (req, res) => {
    return res
      .status(200)
      .json(await accountSessions.list(req.cookies.session_id));
  })
  .delete(async (req, res) => {
    const result = await accountSessions.revokeAll(req.cookies.session_id);
    controller.clearSessionCookie(res);
    return res.status(200).json(result);
  })
  .handler(controller.errorHandlers);
