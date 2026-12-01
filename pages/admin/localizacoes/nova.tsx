import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import LocationGuidance from "components/admin/location-guidance";
import LocationForm from "components/admin/location-form";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:locations");
export default function NewLocationPage(props: AdminPageProps) {
  return (
    <AdminLayout {...props} title="Nova localização" section="locations">
      <Link href="/admin/localizacoes" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para localizações
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
          <h1>Nova localização</h1>
          <p>
            Registre os espaços de exposição, guarda e conservação do acervo.
          </p>
        </div>
      </div>
      <div className={styles.formGrid}>
        <LocationForm />
        <LocationGuidance />
      </div>
    </AdminLayout>
  );
}
