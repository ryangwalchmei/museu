import { ForbiddenError } from "infra/errors";
import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import itemDocument from "models/core/item-document";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);
router.get(getHandler);
router.post(controller.canRequest("create:item_documents"), postHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");

  const user = request.context.user;
  const canReadAll = authorization.can(user, "read:item_documents");
  const feature = canReadAll
    ? "read:item_documents"
    : "read:item_documents:public";
  if (!authorization.can(user, feature))
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: `Verifique se seu usuário possui a feature "${feature}".`,
    });

  const found = await itemDocument.listAll({
    item_id: request.query.item_id as string | undefined,
    document_id: request.query.document_id as string | undefined,
    relationship_type: request.query.relationship_type as string | undefined,
    publicOnly: !canReadAll,
  });
  const secureOutputValues = authorization.filterOutput(user, feature, found);

  return response.status(200).json(secureOutputValues);
}

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const input = authorization.filterInput(
    user,
    "create:item_documents",
    request.body,
  );
  const created = await itemDocument.create(
    input,
    auditContext(request, response),
  );
  const secureOutputValues = authorization.filterOutput(
    user,
    "create:item_documents",
    created,
  );

  return response.status(201).json(secureOutputValues);
}
