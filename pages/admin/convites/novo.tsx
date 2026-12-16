import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import EditorLayout from "components/admin/editor-layout";
import InvitationForm, {
  editorSections,
} from "components/admin/invitation-form";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:user");

export default function NewInvitationPage(props: AdminPageProps) {
  return (
    <AdminLayout {...props} title="Convidar usuário" section="invitations">
      <Link href="/admin/convites" className={styles.backLink}>
        Voltar para convites
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ADMINISTRAÇÃO</p>
          <h1>Convidar usuário</h1>
          <p>Convide uma pessoa para fazer parte da equipe do museu.</p>
        </div>
      </div>
      <EditorLayout
        sections={editorSections}
        title="Convide e defina o acesso inicial"
        description="O convite é válido por 48 horas. A pessoa escolhe a própria senha ao aceitar."
      >
        <InvitationForm enhanced viewerFeatures={props.viewer.features} />
      </EditorLayout>
    </AdminLayout>
  );
}
