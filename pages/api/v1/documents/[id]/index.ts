import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import { ForbiddenError, NotFoundError } from "infra/errors";
import authorization from "models/authorization";
import document from "models/core/document";
import type { User } from "models/user/types";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(getHandler);
router.patch(controller.canRequest("update:documents"), patchHandler);
router.delete(controller.canRequest("delete:documents"), deleteHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");

  const user = request.context.user;
  const canReadAll = authorization.can(user, "read:documents");
  const feature = canReadAll ? "read:documents" : "read:documents:public";

  if (!authorization.can(user, feature)) {
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: `Verifique se seu usuário possui a feature "${feature}".`,
    });
  }

  const found = await document.findOneById(request.query.id as string);

  if (!canReadAll && found.access_level !== "public") {
    throw new NotFoundError({
      message: "Documento não encontrado.",
      action: "Verifique se o identificador do documento está correto.",
    });
  }

  const secureOutputValues = authorization.filterOutput(user, feature, found);

  return response.status(200).json(secureOutputValues);
}

async function patchHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const documentId = request.query.id as string;

  const secureInputValues = authorization.filterInput(
    user,
    "update:documents",
    request.body,
  );

  const updatedDocument = await document.update(
    documentId,
    secureInputValues,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    user,
    "update:documents",
    updatedDocument,
  );

  return response.status(200).json(secureOutputValues);
}

async function deleteHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const documentId = request.query.id as string;
  await document.softDelete(
    documentId,
    (request.context.user as User).id,
    auditContext(request, response),
  );

  return response.status(204).end();
}
