import EditorLayout from "components/admin/editor-layout";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import DocumentForm, { editorSections } from "components/admin/document-form";
import DocumentGuidance from "components/admin/document-guidance";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:documents");
export default function NewDocumentPage(props: AdminPageProps) {
  return (
    <AdminLayout {...props} title="Novo documento" section="documents">
      <Link href="/admin/documentos" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para documentos
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>MEMÓRIA DOCUMENTAL</p>
          <h1>Novo documento</h1>
          <p>
            Cadastre um documento físico, envie um arquivo ou informe um link
            externo.
          </p>
        </div>
      </div>
      <EditorLayout
        title="Organize a memória documental"
        description="Registre a identificação, o suporte e as informações de consulta em um só lugar."
        sections={editorSections}
        guidance={<DocumentGuidance />}
      >
        <DocumentForm
          enhanced
          canReadAgents={props.viewer.features.includes("read:agents")}
          canReadLocations={props.viewer.features.includes("read:locations")}
        />
      </EditorLayout>
    </AdminLayout>
  );
}
