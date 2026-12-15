import ErrorPage from "next/error";
import { resolveItemQr } from "lib/resolve-item-qr";

export const getServerSideProps = resolveItemQr;

export default function ItemQrPage({ statusCode }: { statusCode: number }) {
  return (
    <ErrorPage
      statusCode={statusCode}
      title="Você não possui permissão para consultar este item."
    />
  );
}
