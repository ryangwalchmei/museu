import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import CollectionGuidance from "components/admin/collection-guidance";
import CollectionForm from "components/admin/collection-form";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:collections");
export default function NewCollectionPage(props: AdminPageProps) {
  return (
    <AdminLayout {...props} title="Nova coleção" section="collections">
      <Link href="/admin/colecoes" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para coleções
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
          <h1>Nova coleção</h1>
          <p>Um novo conjunto para preservar e compartilhar a história.</p>
        </div>
      </div>
      <div className={styles.formGrid}>
        <CollectionForm />
        <CollectionGuidance />
      </div>
    </AdminLayout>
  );
}
