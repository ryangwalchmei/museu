import type { GetServerSideProps } from "next";
import controller from "infra/controller";
import { UnauthorizedError } from "infra/errors";
import session from "models/session";
import user from "models/user";
import {
  canAccessAdminFeature,
  type AdminFeature,
  type AdminPageProps,
} from "lib/admin/types";

export default function requireAdmin(
  requiredFeature?: AdminFeature,
): GetServerSideProps<AdminPageProps> {
  return async ({ req, res }) => {
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    const token = req.cookies.session_id;
    const login = {
      redirect: { destination: "/auth/login", permanent: false },
    } as const;
    if (!token) return login;

    try {
      const currentSession = await session.findOneValidByToken(token);
      const currentUser = await user.findOneById(currentSession.user_id);
      const allowed = canAccessAdminFeature(
        currentUser.features,
        requiredFeature,
      );
      if (!allowed) res.statusCode = 403;
      return {
        props: {
          viewer: {
            username: currentUser.username,
            email: currentUser.email,
            avatar_url: currentUser.avatar_url,
            features: currentUser.features,
          },
          allowed,
        },
      };
    } catch (error) {
      if (!(error instanceof UnauthorizedError)) throw error;
      controller.clearSessionCookie(res);
      return login;
    }
  };
}
