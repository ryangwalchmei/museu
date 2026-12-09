import type { NextApiRequest, NextApiResponse } from "next";
import { createRouter } from "next-connect";
import controller from "infra/controller";
import authorization from "models/authorization";
import status from "models/status";

export default createRouter<NextApiRequest, NextApiResponse>()
  .get(getHandler)
  .handler(controller.errorHandlers);

async function getHandler(request: NextApiRequest, response: NextApiResponse) {
  response.setHeader("Cache-Control", "private, no-store, max-age=0");
  const [statusObject, viewer] = await Promise.all([
    status.getStatus(),
    status.findViewer(request.cookies.session_id),
  ]);
  const secureOutputValues = authorization.filterOutput(
    viewer,
    "read:status:all",
    statusObject,
  );

  return response
    .status(statusObject.status === "operational" ? 200 : 503)
    .json(secureOutputValues);
}
