import EditorLayout from "components/admin/editor-layout";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import AgentGuidance from "components/admin/agent-guidance";
import AgentForm, { editorSections } from "components/admin/agent-form";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("create:agents");
export default function NewAgentPage(props: AdminPageProps) {
  return (
    <AdminLayout {...props} title="Novo agente" section="agents">
      <Link href="/admin/agentes" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para agentes
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
          <h1>Novo agente</h1>
          <p>Registre pessoas, organizações e grupos relacionados ao acervo.</p>
        </div>
      </div>
      <EditorLayout
        title="Reconheça quem faz parte da história"
        description="Organize a identificação, a trajetória e os contatos das pessoas e instituições relacionadas ao acervo."
        sections={editorSections}
        guidance={<AgentGuidance />}
      >
        <AgentForm enhanced />
      </EditorLayout>
    </AdminLayout>
  );
}
