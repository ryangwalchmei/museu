import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import { ForbiddenError, ValidationError } from "infra/errors";
import authorization from "models/authorization";
import collectionItem, { PublicationStatus } from "models/core/collection-item";
import { User } from "models/user/types";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);

router.get(getHandler);

router.post(controller.canRequest("create:collection_items"), postHandler);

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

  const {
    search,
    include_inactive,
    collection_id,
    category_id,
    parent_item_id,
    publication_status,
  } = request.query;

  if (
    include_inactive !== undefined &&
    include_inactive !== "true" &&
    include_inactive !== "false"
  )
    throw new ValidationError({
      message: "Filtro de itens inativos inválido.",
      action: "Informe true ou false para include_inactive.",
    });

  const items = await collectionItem.listAll({
    search: search as string | undefined,
    collection_id: collection_id as string | undefined,
    category_id: category_id as string | undefined,
    parent_item_id: parent_item_id as string | undefined,
    publication_status: publication_status as PublicationStatus | undefined,
    includeInactive: canReadAll && include_inactive !== "false",
    publicOnly: !canReadAll,
  });

  return response
    .status(200)
    .json(authorization.filterOutput(user, feature, items));
}

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user as User;
  const input = authorization.filterInput(
    user,
    "create:collection_items",
    request.body,
  );

  const item = await collectionItem.create(
    input,
    user.id,
    auditContext(request, response),
  );

  return response
    .status(201)
    .json(authorization.filterOutput(user, "create:collection_items", item));
}
