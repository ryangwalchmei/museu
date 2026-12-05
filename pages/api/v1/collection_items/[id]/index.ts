import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import { ForbiddenError, NotFoundError } from "infra/errors";
import authorization from "models/authorization";
import collectionItem from "models/core/collection-item";
import { User } from "models/user/types";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);

router.get(getHandler);

router.patch(controller.canRequest("update:collection_items"), patchHandler);

router.delete(controller.canRequest("delete:collection_items"), deleteHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");

  const user = request.context.user;
  const canReadAll = authorization.can(user, "read:collection_items");
  const feature = canReadAll
    ? "read:collection_items"
    : "read:collection_items:public";

  if (!authorization.can(user, feature))
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: `Verifique se seu usuário possui a feature "${feature}".`,
    });

  const item = await collectionItem.findOneById(request.query.id as string);

  if (
    !canReadAll &&
    (!item.is_active || item.publication_status !== "published")
  )
    throw new NotFoundError({
      message: "Item do acervo não encontrado.",
      action: "Verifique se o identificador do item está correto.",
    });

  return response
    .status(200)
    .json(authorization.filterOutput(user, feature, item));
}

async function patchHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user as User;
  const input = authorization.filterInput(
    user,
    "update:collection_items",
    request.body,
  );

  const item = await collectionItem.update(
    request.query.id as string,
    input,
    user.id,
    auditContext(request, response),
  );

  return response
    .status(200)
    .json(authorization.filterOutput(user, "update:collection_items", item));
}

async function deleteHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user as User;

  await collectionItem.softDelete(
    request.query.id as string,
    user.id,
    request.body?.reason,
    auditContext(request, response),
  );

  return response.status(204).end();
}
