import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import collection, { CreateCollectionInput } from "models/core/collection";
import { NextApiResponse } from "next";
import { createRouter } from "next-connect";

export default createRouter<RequestWithContext, NextApiResponse>()
  .use(controller.injectAnonymousOrUser)
  .patch(controller.canRequest("update:collections"), patchHandler)
  .handler(controller.errorHandlers);

async function patchHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const userTryingToPatch = request.context.user;
  const inputInsecure = request.body as CreateCollectionInput;

  const targetCollectionId = String(request.query.collection_id);

  const secureInput = authorization.filterInput(
    userTryingToPatch,
    "update:collections",
    inputInsecure,
  );

  const collectionUpdated = await collection.update(
    targetCollectionId,
    secureInput,
  );

  const secureOutputValues = authorization.filterOutput(
    userTryingToPatch,
    "read:collections",
    collectionUpdated,
  );

  return response.status(200).json(secureOutputValues);
}
