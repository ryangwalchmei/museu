import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import MaterialGuidance from "components/admin/material-guidance";
import MaterialForm from "components/admin/material-form";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:materials");
export default function NewMaterialPage(props: AdminPageProps) {
  return (
    <AdminLayout {...props} title="Novo material" section="materials">
      <Link href="/admin/materiais" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para materiais
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
          <h1>Novo material</h1>
          <p>Padronize a identificação dos materiais que compõem o acervo.</p>
        </div>
      </div>
      <div className={styles.formGrid}>
        <MaterialForm />
        <MaterialGuidance />
      </div>
    </AdminLayout>
  );
}
