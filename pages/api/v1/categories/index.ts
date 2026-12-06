import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import { ForbiddenError } from "infra/errors";
import { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import category from "models/core/category";
import { NextApiResponse } from "next";
import { createRouter } from "next-connect";

export default createRouter<RequestWithContext, NextApiResponse>()
  .use(controller.injectAnonymousOrUser)
  .post(controller.canRequest("create:categories"), postHandler)
  .get(getHandler)
  .handler(controller.errorHandlers);

async function postHandler(req: RequestWithContext, res: NextApiResponse) {
  const insecureInput = req.body;
  const userTryingToCreate = req.context.user;
  const secureInput = authorization.filterInput(
    userTryingToCreate,
    "create:categories",
    insecureInput,
  );
  const categoryCreated = await category.create(
    secureInput,
    auditContext(req, res),
  );

  const secureOutput = authorization.filterOutput(
    userTryingToCreate,
    "read:categories",
    categoryCreated,
  );

  return res.status(201).json(secureOutput);
}

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;

  const canReadAllCategories = authorization.can(user, "read:categories");
  if (
    !canReadAllCategories &&
    !authorization.can(user, "read:categories:public")
  ) {
    throw new ForbiddenError({
      message: "Você não possui permissão para consultar categorias.",
      action: "Solicite acesso à pessoa responsável pelo museu.",
    });
  }
  response.setHeader("Cache-Control", "private, no-store, max-age=0");

  const categoriesFound = await category.findAll({
    includeInactive: canReadAllCategories,
  });

  const secureOutputValues = authorization.filterOutput(
    user,
    canReadAllCategories ? "read:categories" : "read:categories:public",
    categoriesFound,
  );

  return response.status(200).json(secureOutputValues);
}
