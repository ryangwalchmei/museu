import { resolveItemQr } from "lib/resolve-item-qr";
import type { ItemLinkPageProps } from "lib/public-item";
import PublicItemPage from "components/public-item-page";
import PublicItemAccess from "components/public-item-access";

export const getServerSideProps = resolveItemQr;

export default function ItemQrPage(props: ItemLinkPageProps) {
  if ("item" in props) return <PublicItemPage {...props} />;
  return <PublicItemAccess {...props} />;
}
