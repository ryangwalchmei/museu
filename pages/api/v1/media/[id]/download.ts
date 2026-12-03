import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import { ForbiddenError, NotFoundError } from "infra/errors";
import storage from "infra/storage";
import authorization from "models/authorization";
import media from "models/core/media";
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
  const canReadAll = authorization.can(user, "read:media");
  const feature = canReadAll ? "read:media" : "read:media:public";

  if (!authorization.can(user, feature)) {
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: `Verifique se seu usuário possui a feature "${feature}".`,
    });
  }

  const found = await media.findOneById(request.query.id as string);

  if (!canReadAll && !found.publication_allowed) {
    throw new NotFoundError({
      message: "A mídia informada não foi encontrada.",
    });
  }

  const expiresIn = storage.normalizeExpiration(request.query.expires_in);

  const url = await storage.getTempUrlDownload(found.storage_key, expiresIn);

  return response.status(200).json({
    url,
    expires_in: expiresIn,
  });
}
