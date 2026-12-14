import type { NextApiRequest, NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import invitation from "models/user-invitation";
import authorization from "models/authorization";

const router = createRouter<NextApiRequest, NextApiResponse>();
// A valid invitation must work without a session or with an expired cookie.
router.use((_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  response.setHeader("Referrer-Policy", "no-referrer");
  return next();
});
router.post(postHandler);
export default router.handler(controller.errorHandlers);

async function postHandler(request: NextApiRequest, response: NextApiResponse) {
  const result = await invitation.validate(request.body?.token);

  // This output context exists only after the model validates or consumes the token.
  const secureOutputValues = authorization.filterOutput(
    { features: ["read:invitation_token"] },
    "read:invitation_token",
    result,
  );
  return response.status(200).json(secureOutputValues);
}
