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
  const events = await auditEvent.listAll({
    actor_username: request.query.actor_username as string | undefined,
    start_date: request.query.start_date as string | undefined,
    end_date: request.query.end_date as string | undefined,
    entity_type: request.query.entity_type as string | undefined,
    entity_id: request.query.entity_id as string | undefined,
    actor_user_id: request.query.actor_user_id as string | undefined,
    action: request.query.action as string | undefined,
    request_id: request.query.request_id as string | undefined,
    limit: request.query.limit as string | undefined,
    offset: request.query.offset as string | undefined,
  });
  return response
    .status(200)
    .json(
      authorization.filterOutput(
        request.context.user,
        "read:audit_events",
        events,
      ),
    );
}
