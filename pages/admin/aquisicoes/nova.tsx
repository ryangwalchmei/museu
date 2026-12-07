import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import AcquisitionForm from "components/admin/acquisition-form";
import AcquisitionGuidance from "components/admin/acquisition-guidance";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:acquisitions");

export default function NewAcquisitionPage(props: AdminPageProps) {
  return (
    <AdminLayout {...props} title="Nova aquisição" section="acquisitions">
      <Link href="/admin/aquisicoes" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para aquisições
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
          <h1>Nova aquisição</h1>
          <p>
            Prepare o rascunho com a forma de aquisição e as informações
            conhecidas.
          </p>
        </div>
      </div>
      <div className={styles.formGrid}>
        <AcquisitionForm features={props.viewer.features} />
        <AcquisitionGuidance />
      </div>
    </AdminLayout>
  );
}
