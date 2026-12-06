import auditContext from "infra/controller/audit";
import controller from "infra/controller";
import { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import collection, { CreateCollectionInput } from "models/core/collection";
import { User } from "models/user/types";
import { NextApiResponse } from "next";
import { createRouter } from "next-connect";

export default createRouter<RequestWithContext, NextApiResponse>()
  .use(controller.injectAnonymousOrUser)
  .get(controller.canRequest("read:collections"), getHandler)
  .patch(controller.canRequest("update:collections"), patchHandler)
  .delete(controller.canRequest("remove:collections"), deleteHandler)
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
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    userTryingToPatch,
    "read:collections",
    collectionUpdated,
  );

  return response.status(200).json(secureOutputValues);
}

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const userTryingToGet = request.context.user;
  const targetCollectionId = String(request.query.collection_id);

  const insecureOutput = await collection.findOneById(targetCollectionId);
  const secureOutputValues = authorization.filterOutput(
    userTryingToGet,
    "read:collections",
    insecureOutput,
  );

  return response.status(200).json(secureOutputValues);
}

async function deleteHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  const userTryingToDelete = request.context.user as User;
  const targetCollectionId = String(request.query.collection_id);

  const removedCollection = await collection.softDelete(
    targetCollectionId,
    userTryingToDelete,
    auditContext(request, response),
  );

  const secureOutputValues = authorization.filterOutput(
    userTryingToDelete,
    "read:collections",
    removedCollection,
  );

  return response.status(200).json(secureOutputValues);
}
