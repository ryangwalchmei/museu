import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import locationModel from "models/core/location";
import { NextApiResponse } from "next";
import { createRouter } from "next-connect";

export default createRouter<RequestWithContext, NextApiResponse>()
  .use(controller.injectAnonymousOrUser)
  .post(controller.canRequest("create:locations"), postHandler)
  .get(controller.canRequest("read:locations"), getHandler)
  .handler(controller.errorHandlers);

async function postHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const user = request.context.user;

  const secureInputValues = authorization.filterInput(
    user,
    "create:locations",
    request.body,
  );

  const locationCreated = await locationModel.create(
    secureInputValues,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    user,
    "create:locations",
    locationCreated,
  );

  return response.status(201).json(secureOutputValues);
}

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  const locations = await locationModel.findAll({ includeInactive: true });
  const secureOutput = authorization.filterOutput(
    request.context.user,
    "read:locations",
    locations,
  );
  return response.status(200).json(secureOutput);
}
