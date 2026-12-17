import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import accountRequest from "infra/controller/account";
import type { RequestWithContext } from "infra/controller/types";
import emailChange from "models/account/email-change";

export default createRouter<RequestWithContext, NextApiResponse>()
  .use(accountRequest)
  .use(controller.injectAnonymousOrUser)
  .use(controller.canRequest("read:session"))
  .get(async (req, res) =>
    res.status(200).json(await emailChange.pending(req.cookies.session_id)),
  )
  .post(async (req, res) =>
    res
      .status(202)
      .json(await emailChange.request(req.cookies.session_id, req.body)),
  )
  .delete(async (req, res) =>
    res.status(200).json(await emailChange.cancel(req.cookies.session_id)),
  )
  .handler(controller.errorHandlers);
