import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import accountRequest from "infra/controller/account";
import type { RequestWithContext } from "infra/controller/types";
import passwordChange from "models/account/password-change";

export default createRouter<RequestWithContext, NextApiResponse>()
  .use(accountRequest)
  .use(controller.injectAnonymousOrUser)
  .use(controller.canRequest("read:session"))
  .post(async (req, res) => {
    const result = await passwordChange.change(
      req.cookies.session_id,
      req.body,
    );
    controller.clearSessionCookie(res);
    return res.status(200).json(result);
  })
  .handler(controller.errorHandlers);
