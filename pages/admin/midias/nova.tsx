import EditorLayout from "components/admin/editor-layout";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import MediaForm, { editorSections } from "components/admin/media-form";
import MediaGuidance from "components/admin/media-guidance";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:media");
export default function NewMediaPage(props: AdminPageProps) {
  return (
    <AdminLayout {...props} title="Nova mídia" section="media">
      <Link href="/admin/midias" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para mídias
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>MEMÓRIA EM IMAGENS E SONS</p>
          <h1>Nova mídia</h1>
          <p>
            Envie um arquivo e registre as informações que acompanham sua
            história.
          </p>
        </div>
      </div>
      <EditorLayout
        title="Preserve o arquivo e sua história"
        description="Organize a autoria e os direitos de uso junto com o envio da mídia."
        sections={editorSections}
        guidance={<MediaGuidance />}
      >
        <MediaForm
          enhanced
          canReadAgents={props.viewer.features.includes("read:agents")}
        />
      </EditorLayout>
    </AdminLayout>
  );
}
