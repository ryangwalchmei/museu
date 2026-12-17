import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import accountRequest from "infra/controller/account";
import type { RequestWithContext } from "infra/controller/types";
import account from "models/account";

export default createRouter<RequestWithContext, NextApiResponse>()
  .use(accountRequest)
  .use(controller.injectAnonymousOrUser)
  .use(controller.canRequest("read:session"))
  .get(async (req, res) =>
    res.status(200).json(await account.profile(req.cookies.session_id)),
  )
  .patch(async (req, res) =>
    res
      .status(200)
      .json(await account.updateProfile(req.cookies.session_id, req.body)),
  )
  .handler(controller.errorHandlers);
