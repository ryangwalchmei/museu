import EditorLayout from "components/admin/editor-layout";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import MaterialGuidance from "components/admin/material-guidance";
import MaterialForm, { editorSections } from "components/admin/material-form";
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
      <EditorLayout
        title="Um vocabulário comum para o acervo"
        description="Use um nome consistente para facilitar a descrição e a pesquisa dos itens."
        sections={editorSections}
        guidance={<MaterialGuidance />}
      >
        <MaterialForm enhanced />
      </EditorLayout>
    </AdminLayout>
  );
}
