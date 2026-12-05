import controller from "infra/controller";
import type { RequestWithContext } from "infra/controller/types";
import authorization from "models/authorization";
import auditEvent from "models/audit-event";
import type { NextApiResponse } from "next";
import { createRouter } from "next-connect";

const router = createRouter<RequestWithContext, NextApiResponse>();
router.use(controller.injectAnonymousOrUser);
router.get(controller.canRequest("read:audit_events"), getHandler);

export default router.handler(controller.errorHandlers);

async function getHandler(
  request: RequestWithContext,
  response: NextApiResponse,
) {
  response.setHeader("Cache-Control", "private, no-store");
  const event = await auditEvent.findOneById(request.query.id as string);
  return response
    .status(200)
    .json(
      authorization.filterOutput(
        request.context.user,
        "read:audit_events",
        event,
      ),
    );
}
