import type { GetServerSideProps } from "next";
import { NotFoundError } from "infra/errors";
import requireAdmin from "lib/require-admin";
import { loginReturnPath } from "lib/login-return";
import collectionItem from "models/core/collection-item";

export const resolveItemQr: GetServerSideProps<{
  statusCode: number;
}> = async (context) => {
  context.res.setHeader("Cache-Control", "private, no-store, max-age=0");

  const id = context.params?.id;
  const path = typeof id === "string" ? loginReturnPath(`/q/item/${id}`) : "/";

  if (path === "/") return { notFound: true };

  const access = await requireAdmin("read:collection_items")(context);

  if ("redirect" in access) {
    return {
      redirect: {
        destination: `/auth/login?retorno=${encodeURIComponent(path)}`,
        permanent: false,
      },
    };
  }

  if (!("props" in access)) return access;

  const props = await access.props;
  if (!props.allowed) return { props: { statusCode: 403 } };

  try {
    const item = await collectionItem.findOneById((id as string).toLowerCase());

    return {
      redirect: {
        destination: `/admin/pecas/${item.id}`,
        permanent: false,
      },
    };
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    return { notFound: true };
  }
};
