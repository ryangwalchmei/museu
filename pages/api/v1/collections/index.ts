import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import collection from "models/core/collection";
import { NextApiResponse } from "next";
import { createRouter } from "next-connect";

export default createRouter<RequestWithContext, NextApiResponse>()
  .use(controller.injectAnonymousOrUser)
  .post(controller.canRequest("create:collections"), postHandler)
  .handler(controller.errorHandlers);

async function postHandler(req: RequestWithContext, res: NextApiResponse) {
  const insecureInput = req.body;
  const userTryingToCreate = req.context.user;
  const secureInput = authorization.filterInput(
    userTryingToCreate,
    "create:collections",
    insecureInput,
  );
  const collectionCreated = await collection.create(secureInput);

  const secureOutput = authorization.filterOutput(
    userTryingToCreate,
    "read:collections",
    collectionCreated,
  );

  return res.status(200).json(secureOutput);
}
