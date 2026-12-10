import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import { featureCatalog } from "models/authorization/feature-catalog";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:roles"), getHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  _request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  const features = Object.entries(featureCatalog).map(([code, definition]) => ({
    code,
    ...definition,
  }));
  return response.status(200).json(features);
}
