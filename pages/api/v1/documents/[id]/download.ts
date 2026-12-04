import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import { ForbiddenError, NotFoundError, ValidationError } from "infra/errors";
import storage from "infra/storage";
import authorization from "models/authorization";
import document from "models/core/document";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(getHandler);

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

  if (!found.storage_key) {
    throw new NotFoundError({
      message: "O documento não possui arquivo armazenado.",
      action: "Consulte a URL externa ou a localização física do documento.",
    });
  }

  const expiresIn = storage.normalizeExpiration(request.query.expires_in);
  const attachment = request.query.attachment;
  if (
    attachment !== undefined &&
    attachment !== "true" &&
    attachment !== "false"
  ) {
    throw new ValidationError({
      message: "Opção de download inválida.",
      action: "Informe true ou false para attachment.",
    });
  }

  const url = await storage.getTempUrlDownload(
    found.storage_key,
    expiresIn,
    attachment === "true"
      ? `${found.title.replace(/[\\/\r\n]/g, "_")}.${found.storage_key.split(".").pop()}`
      : undefined,
  );

  return response.status(200).json({
    url,
    expires_in: expiresIn,
  });
}
