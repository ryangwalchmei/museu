import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import { ForbiddenError } from "infra/errors";
import authorization from "models/authorization";
import user from "models/user";
import { NextApiResponse } from "next";
import { createRouter } from "next-connect";

export default createRouter<RequestWithContext, NextApiResponse>()
  .use(controller.injectAnonymousOrUser)
  .get(
    controller.canRequest("read:user"),
    controller.canRequest("read:user:others"),
    getHandler,
  )
  .post(controller.canRequest("create:user"), postHandler)
  .handler(controller.errorHandlers);

async function getHandler(req: RequestWithContext, res: NextApiResponse) {
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  const users = await user.listAll();
  const secureOutput = authorization.filterOutput(
    req.context.user,
    "read:user:others",
    users,
  );
  return res.status(200).json(secureOutput);
}

async function postHandler() {
  throw new ForbiddenError({
    message: "O cadastro de usuários requer um convite.",
    action: "Envie um convite para que o usuário conclua seu cadastro.",
  });
}
