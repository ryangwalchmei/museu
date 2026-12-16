import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import EditorLayout from "components/admin/editor-layout";
import RoleForm, { editorSections } from "components/admin/role-form";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:roles");

export default function NewRolePage(props: AdminPageProps) {
  return (
    <AdminLayout {...props} title="Novo papel" section="roles">
      <Link href="/admin/papeis" className={styles.backLink}>
        Voltar para papéis e permissões
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ADMINISTRAÇÃO</p>
          <h1>Novo papel</h1>
          <p>
            Organize permissões de acordo com as responsabilidades da equipe.
          </p>
        </div>
      </div>
      <EditorLayout
        sections={editorSections}
        title="Acesso de acordo com a responsabilidade"
        description="Organize as permissões e registre o motivo da criação deste papel."
      >
        <RoleForm enhanced viewerFeatures={props.viewer.features} />
      </EditorLayout>
    </AdminLayout>
  );
}
