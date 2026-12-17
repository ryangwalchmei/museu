import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import accountRequest from "infra/controller/account";
import type { RequestWithContext } from "infra/controller/types";
import emailChange from "models/account/email-change";

// The one-time token is the authorization. Opening the email's GET link never changes the account.
export default createRouter<RequestWithContext, NextApiResponse>()
  .use(accountRequest)
  .post(async (req, res) =>
    res.status(200).json(await emailChange.confirm(req.body?.token)),
  )
  .handler(controller.errorHandlers);
