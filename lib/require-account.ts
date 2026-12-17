import type { GetServerSideProps } from "next";
import controller from "infra/controller";
import { UnauthorizedError } from "infra/errors";
import session from "models/session";
import user from "models/user";
import authorization from "models/authorization";

const requireAccount: GetServerSideProps<Record<string, never>> = async ({
  req,
  res,
}) => {
  res.setHeader("Cache-Control", "private, no-store, max-age=0");
  const login = {
    redirect: { destination: "/auth/login?retorno=%2Fconta", permanent: false },
  } as const;
  if (!req.cookies.session_id) return login;
  try {
    const current = await session.findOneValidByToken(req.cookies.session_id);
    const viewer = await user.findOneById(current.user_id);
    if (!authorization.can(viewer, "read:session")) return { notFound: true };
    await session.touch(current.id);
    return { props: {} };
  } catch (error) {
    if (!(error instanceof UnauthorizedError)) throw error;
    controller.clearSessionCookie(res);
    return login;
  }
};

export default requireAccount;
