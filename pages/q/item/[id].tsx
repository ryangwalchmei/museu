import ErrorPage from "next/error";
import { resolveItemQr } from "lib/resolve-item-qr";
import type { ItemLinkPageProps } from "lib/public-item";
import PublicItemPage from "components/public-item-page";

export const getServerSideProps = resolveItemQr;

export default function ItemQrPage(props: ItemLinkPageProps) {
  if ("item" in props) return <PublicItemPage {...props} />;
  return (
    <ErrorPage
      statusCode={props.statusCode}
      title="Você não possui permissão para consultar este item."
    />
  );
}
