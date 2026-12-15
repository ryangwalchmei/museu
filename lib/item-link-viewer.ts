import type { ServerResponse } from "node:http";
import controller from "infra/controller";
import type { AnonymousUser } from "infra/controller/types";
import { UnauthorizedError } from "infra/errors";
import session from "models/session";
import user from "models/user";
import type { User } from "models/user/types";

export type ItemLinkViewer = User | AnonymousUser;

export async function itemLinkViewer(
  cookies: Partial<Record<string, string>>,
  response: ServerResponse,
): Promise<{ viewer: ItemLinkViewer; authenticated: boolean }> {
  if (cookies.session_id) {
    try {
      const currentSession = await session.findOneValidByToken(
        cookies.session_id,
      );
      return {
        viewer: await user.findOneById(currentSession.user_id),
        authenticated: true,
      };
    } catch (error) {
      if (!(error instanceof UnauthorizedError)) throw error;
      controller.clearSessionCookie(response);
    }
  }

  // These permissions apply only to the public shared-item experience.
  return {
    viewer: {
      features: [
        "read:collection_items:public",
        "read:item_media:public",
        "read:media:public",
      ],
    },
    authenticated: false,
  };
}
