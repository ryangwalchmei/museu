import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import ItemQrReader from "components/admin/item-qr-reader";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("read:collection_items");

export default function ItemQrReaderPage(props: AdminPageProps) {
  return (
    <AdminLayout {...props} title="Ler QR Code" section="collection_items">
      <Link href="/admin/pecas" className={styles.backLink}>
        Voltar aos itens do acervo
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>CONSULTA DO ACERVO</p>
          <h1>Ler QR Code</h1>
          <p>Escaneie a etiqueta para abrir a ficha do item.</p>
        </div>
      </div>
      <ItemQrReader />
    </AdminLayout>
  );
}
