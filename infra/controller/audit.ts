import { randomUUID } from "node:crypto";
import type { NextApiResponse } from "next";
import type { RequestWithContext } from "./types";
import type { AuditContext } from "models/audit-event";
import type { User } from "models/user/types";

// Called only after the endpoint has authenticated and authorized the mutation.
export default function auditContext(
  request: RequestWithContext,
  response: NextApiResponse,
): AuditContext {
  const requestId = randomUUID();
  response.setHeader("X-Request-Id", requestId);

  return {
    actor_type: "user",
    actor_user_id: (request.context.user as User).id,
    request_id: requestId,
    reason: request.body?.reason,
  };
}
