import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import { NotFoundError } from "infra/errors";
import authorization from "models/authorization";
import location from "models/core/location";
import { User } from "models/user/types";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();

router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:locations"), getHandler);
router.patch(controller.canRequest("update:locations"), patchHandler);
router.delete(controller.canRequest("delete:locations"), deleteHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  const user = request.context.user;
  const locationId = request.query.location_id as string;

  const locationFound = await location.findOneById(locationId);
  if (!locationFound) {
    throw new NotFoundError({
      message: "Localização não encontrada.",
      action: "Verifique se o identificador da localização está correto.",
    });
  }

  const secureOutputValues = authorization.filterOutput(
    user,
    "read:locations",
    locationFound,
  );

  return response.status(200).json(secureOutputValues);
}

async function patchHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;
  const locationId = request.query.location_id as string;

  const secureInputValues = authorization.filterInput(
    user,
    "update:locations",
    request.body,
  );

  const locationUpdated = await location.update(
    locationId,
    secureInputValues,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    user,
    "update:locations",
    locationUpdated,
  );

  return response.status(200).json(secureOutputValues);
}

async function deleteHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user as User;
  const locationId = request.query.location_id as string;

  await location.softDelete(
    locationId,
    user.id,
    auditContext(request, response),
  );

  return response.status(204).end();
}
