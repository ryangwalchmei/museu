import type { NextApiRequest, NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import passwordReset from "models/password-reset";
import accountRequest from "infra/controller/account";

const router = createRouter<NextApiRequest, NextApiResponse>();
router.use(accountRequest);
router.post(postHandler);

export default router.handler(controller.errorHandlers);

async function postHandler(request: NextApiRequest, response: NextApiResponse) {
  const result = await passwordReset.validate(request.body?.token);
  return response.status(200).json(result);
}
