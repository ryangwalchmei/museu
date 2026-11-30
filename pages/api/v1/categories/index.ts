import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import category from "models/core/category";
import { NextApiResponse } from "next";
import { createRouter } from "next-connect";

export default createRouter<RequestWithContext, NextApiResponse>()
  .use(controller.injectAnonymousOrUser)
  .post(controller.canRequest("create:categories"), postHandler)
  .handler(controller.errorHandlers);

async function postHandler(req: RequestWithContext, res: NextApiResponse) {
  const insecureInput = req.body;
  const userTryingToCreate = req.context.user;
  const secureInput = authorization.filterInput(
    userTryingToCreate,
    "create:categories",
    insecureInput,
  );
  const categoryCreated = await category.create(secureInput);

  const secureOutput = authorization.filterOutput(
    userTryingToCreate,
    "read:categories",
    categoryCreated,
  );

  return res.status(201).json(secureOutput);
}
