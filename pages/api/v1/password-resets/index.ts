import type { NextApiRequest, NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import passwordReset from "models/password-reset";

// Recovery must also work with an expired session cookie.
const router = createRouter<NextApiRequest, NextApiResponse>();
router.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  return next();
});
router.post(postHandler);
router.patch(patchHandler);

export default router.handler(controller.errorHandlers);

async function postHandler(request: NextApiRequest, response: NextApiResponse) {
  const result = await passwordReset.requestReset(request.body);
  return response.status(200).json(result);
}

async function patchHandler(
  request: NextApiRequest,
  response: NextApiResponse,
) {
  const result = await passwordReset.reset(request.body);
  controller.clearSessionCookie(response);
  return response.status(200).json(result);
}
