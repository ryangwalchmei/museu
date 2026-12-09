import { useRouter } from "next/router";
import { adminReturnPath } from "lib/admin/navigation";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import CollectionItemForm from "components/admin/collection-item-form";
import CollectionItemGuidance from "components/admin/collection-item-guidance";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:collection_items");
export default function NewCollectionItemPage(props: AdminPageProps) {
  const router = useRouter();
  return (
    <AdminLayout {...props} title="Novo item" section="collection_items">
      <Link
        href={adminReturnPath(router.query.retorno, "/admin/pecas")}
        className={styles.backLink}
      >
        <AdminIcon name="back" />
        Voltar para itens
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ACERVO MUSEOLÓGICO</p>
          <h1>Novo item</h1>
          <p>
            Registre a identificação, a história e as condições de publicação da
            item.
          </p>
        </div>
      </div>
      <div className={styles.formGrid}>
        <CollectionItemForm features={props.viewer.features} />
        <CollectionItemGuidance />
      </div>
    </AdminLayout>
  );
}
