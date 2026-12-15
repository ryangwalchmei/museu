import type { GetServerSideProps } from "next";
import { NotFoundError } from "infra/errors";
import authorization from "models/authorization";
import { itemLinkViewer } from "lib/item-link-viewer";
import { publicItemMedia } from "lib/public-item-media";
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

  function unavailable(
    statusCode: 403 | 404,
    authenticated: boolean,
    returnPath: string | null = null,
  ) {
    context.res.statusCode = statusCode;
    return { props: { statusCode, authenticated, returnPath } };
  }

  if (path === "/") return unavailable(404, false);

  const { viewer, authenticated } = await itemLinkViewer(
    context.req.cookies,
    context.res,
  );

  const canReadAll = authorization.can(viewer, "read:collection_items");
  const canReadPublic = authorization.can(
    viewer,
    "read:collection_items:public",
  );
  if (!canReadAll && !canReadPublic) {
    return unavailable(403, authenticated, path);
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
      return unavailable(403, authenticated, path);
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
        media: await publicItemMedia(item.id, viewer),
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
    return unavailable(404, authenticated);
  }
};
