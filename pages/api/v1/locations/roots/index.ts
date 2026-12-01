import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import { ForbiddenError } from "infra/errors";
import authorization from "models/authorization";
import location from "models/core/location";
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
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  const user = request.context.user;

  if (!authorization.can(user, "read:locations")) {
    throw new ForbiddenError({
      message: "Você não possui permissão para executar essa ação",
      action: 'Verifique se seu usuário possui a feature "read:locations".',
    });
  }

  const locationsFound = await location.findAllRoots({
    includeInactive: true,
  });

  const secureOutputValues = authorization.filterOutput(
    user,
    "read:locations",
    locationsFound,
  );

  return response.status(200).json(secureOutputValues);
}
