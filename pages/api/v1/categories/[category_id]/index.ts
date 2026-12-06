import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import { ForbiddenError } from "infra/errors";
import authorization from "models/authorization";
import category from "models/core/category";
import { User } from "models/user/types";
import { NextApiResponse } from "next";
import { createRouter } from "next-connect";

export default createRouter<RequestWithContext, NextApiResponse>()
  .use(controller.injectAnonymousOrUser)
  .patch(controller.canRequest("update:categories"), patchHandler)
  .delete(controller.canRequest("remove:categories"), deleteHandler)
  .handler(controller.errorHandlers);

async function patchHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const categoryId = request.query.category_id as string;
  const insecureInputValues = request.body;

  if (!authorization.can(user, "update:categories")) {
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: 'Verifique se seu usuário possui a feature "update:categories".',
    });
  }

  const secureInputValues = authorization.filterInput(
    user,
    "update:categories",
    insecureInputValues,
  );

  const categoryUpdated = await category.update(
    categoryId,
    secureInputValues,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    user,
    "update:categories",
    categoryUpdated,
  );

  return response.status(200).json(secureOutputValues);
}

async function deleteHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user as User;
  const categoryId = request.query.category_id as string;

  const deletedCategory = await category.softDelete(
    categoryId,
    user.id!,
    auditContext(request, response),
  );

  return response.status(204).json(deletedCategory);
}
