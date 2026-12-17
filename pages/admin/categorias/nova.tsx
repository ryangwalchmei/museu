import EditorLayout from "components/admin/editor-layout";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import CategoryGuidance from "components/admin/category-guidance";
import CategoryForm, { editorSections } from "components/admin/category-form";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:categories");
export default function NewCategoryPage(props: AdminPageProps) {
  return (
    <AdminLayout {...props} title="Nova categoria" section="categories">
      <Link href="/admin/categorias" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para categorias
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
          <h1>Nova categoria</h1>
          <p>Uma nova classificação para organizar e descrever o acervo.</p>
        </div>
      </div>
      <EditorLayout
        title="Uma classificação fácil de encontrar"
        description="Use termos claros e organize a categoria dentro da hierarquia do acervo."
        sections={editorSections}
        guidance={<CategoryGuidance />}
      >
        <CategoryForm enhanced />
      </EditorLayout>
    </AdminLayout>
  );
}
