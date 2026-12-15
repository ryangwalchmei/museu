import type { GetServerSideProps } from "next";
import { NotFoundError, UnauthorizedError } from "infra/errors";
import controller from "infra/controller";
import type { AnonymousUser } from "infra/controller/types";
import authorization from "models/authorization";
import session from "models/session";
import user from "models/user";
import type { User } from "models/user/types";
import { itemLink } from "lib/item-link";
import type { ItemLinkPageProps } from "lib/public-item";
import { loginReturnPath } from "lib/login-return";
import collectionItem from "models/core/collection-item";

export const resolveItemQr: GetServerSideProps<ItemLinkPageProps> = async (
  context,
) => {
  context.res.setHeader("Cache-Control", "private, no-store, max-age=0");

  const id = context.params?.id;
  const path = typeof id === "string" ? loginReturnPath(`/q/item/${id}`) : "/";

  if (path === "/") return { notFound: true };

  // Shared links allow anonymous visitors to read the public item fields.
  // This does not grant access to administrative pages or related resources.
  let viewer: User | AnonymousUser = {
    features: ["read:collection_items:public"],
  };
  let authenticated = false;
  const token = context.req.cookies.session_id;
  if (token) {
    try {
      const currentSession = await session.findOneValidByToken(token);
      viewer = await user.findOneById(currentSession.user_id);
      authenticated = true;
    } catch (error) {
      if (!(error instanceof UnauthorizedError)) throw error;
      controller.clearSessionCookie(context.res);
    }
  }

  const canReadAll = authorization.can(viewer, "read:collection_items");
  const canReadPublic = authorization.can(
    viewer,
    "read:collection_items:public",
  );
  if (!canReadAll && !canReadPublic) {
    context.res.statusCode = 403;
    return { props: { statusCode: 403 } };
  }

  try {
    const item = await collectionItem.findOneById((id as string).toLowerCase());

    if (canReadAll) {
      return {
        redirect: {
          destination: `/admin/pecas/${item.id}`,
          permanent: false,
        },
      };
    }

    if (!item.is_active || item.publication_status !== "published") {
      if (!authenticated) {
        return {
          redirect: {
            destination: `/auth/login?retorno=${encodeURIComponent(path)}`,
            permanent: false,
          },
        };
      }
      context.res.statusCode = 403;
      return { props: { statusCode: 403 } };
    }

    const output = authorization.filterOutput(
      viewer,
      "read:collection_items:public",
      item,
    );
    return {
      props: {
        authenticated,
        shareUrl: itemLink(output.id),
        item: {
          id: output.id,
          record_code: output.record_code,
          title: output.title,
          object_name: output.object_name,
          description: output.description,
          historical_context: output.historical_context,
          provenance_summary: output.provenance_summary,
          production_start_year: output.production_start_year,
          production_end_year: output.production_end_year,
          production_date_description: output.production_date_description,
          production_place: output.production_place,
          inscriptions: output.inscriptions,
        },
      },
    };
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    return { notFound: true };
  }
};
