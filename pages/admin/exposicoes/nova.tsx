import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import ExhibitionForm from "components/admin/exhibition-form";
import ExhibitionGuidance from "components/admin/exhibition-guidance";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:exhibitions");

export default function NewExhibitionPage(props: AdminPageProps) {
  return (
    <AdminLayout {...props} title="Nova exposição" section="exhibitions">
      <Link href="/admin/exposicoes" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para exposições
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
          <h1>Nova exposição</h1>
          <p>
            Comece pelo título e pelo tipo. Você poderá completar o planejamento
            depois.
          </p>
        </div>
      </div>
      <div className={styles.formGrid}>
        <ExhibitionForm features={props.viewer.features} />
        <ExhibitionGuidance />
      </div>
    </AdminLayout>
  );
}
