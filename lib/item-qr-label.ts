import type { GetServerSideProps } from "next";
import QRCode from "qrcode";
import { NotFoundError } from "infra/errors";
import webserver from "infra/webserver";
import authorization from "models/authorization";
import collectionItem from "models/core/collection-item";
import requireAdmin from "lib/require-admin";
import { loginReturnPath } from "lib/login-return";
import type { AdminPageProps } from "lib/admin/types";

export type ItemQrLabelProps = AdminPageProps & {
  label: {
    id: string;
    title: string;
    record_code: string;
    url: string;
    image: string;
  } | null;
};

export const getItemQrLabel: GetServerSideProps<ItemQrLabelProps> = async (
  context,
) => {
  const access = await requireAdmin("read:collection_items")(context);
  if (!("props" in access)) return access;

  const props = await access.props;
  if (!props.allowed) return { props: { ...props, label: null } };

  const id = context.params?.item_id;
  const path = typeof id === "string" ? loginReturnPath(`/q/item/${id}`) : "/";
  if (path === "/") return { notFound: true };

  try {
    const item = await collectionItem.findOneById((id as string).toLowerCase());
    const output = authorization.filterOutput(
      props.viewer,
      "read:collection_items",
      item,
    );
    const url = new URL(path, webserver.origin).href;
    const image = await QRCode.toDataURL(url, {
      errorCorrectionLevel: "M",
      margin: 4,
      scale: 12,
      color: { dark: "#000000ff", light: "#ffffffff" },
    });

    return {
      props: {
        ...props,
        label: {
          id: output.id,
          title: output.title,
          record_code: output.record_code,
          url,
          image,
        },
      },
    };
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    return { notFound: true };
  }
};
