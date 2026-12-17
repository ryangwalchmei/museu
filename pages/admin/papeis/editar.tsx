import Link from "next/link";
import { useRouter } from "next/router";
import AdminLayout from "components/admin/admin-layout";
import EditorLayout from "components/admin/editor-layout";
import RoleForm, { editorSections } from "components/admin/role-form";
import useRoles from "hooks/use-roles";
import requireAdmin from "lib/require-admin";
import { canEditRole } from "lib/admin/roles";
import type { AdminPageProps } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("update:roles");

export default function EditRolePage(props: AdminPageProps) {
  const { query } = useRouter();
  const { roles, loading, error, reload } = useRoles(props.allowed);
  const role = roles.find((entry) => entry.id === query.id);
  return (
    <AdminLayout {...props} title="Editar papel" section="roles">
      <Link href="/admin/papeis" className={styles.backLink}>
        Voltar para papéis e permissões
      </Link>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ADMINISTRAÇÃO</p>
          <h1>Editar papel</h1>
          <p>Revise o impacto sobre os usuários antes de salvar.</p>
        </div>
      </div>
      {loading ? (
        <p role="status" className={styles.loading}>
          Carregando papel…
        </p>
      ) : error ? (
        <div className={styles.empty}>
          <p role="alert">{error}</p>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={reload}
          >
            Tentar novamente
          </button>
        </div>
      ) : !role ? (
        <p role="alert">
          Papel não encontrado. Volte à listagem para consultar os papéis
          disponíveis.
        </p>
      ) : !canEditRole(props.viewer.features, role) ? (
        <p role="alert" className={styles.errorNotice}>
          Você não pode editar este papel. Ele inclui permissões protegidas ou
          que você não possui.
        </p>
      ) : (
        <EditorLayout
          sections={editorSections}
          title="Revise o impacto das permissões"
          description="As mudanças neste papel afetam os usuários que o utilizam. Registre a justificativa antes de salvar."
          record={{
            name: role.name,
            detail: role.is_system ? "Papel do sistema" : "Papel personalizado",
            created_at: role.created_at,
            updated_at: role.updated_at,
          }}
        >
          <RoleForm
            enhanced
            key={role.id}
            role={role}
            viewerFeatures={props.viewer.features}
          />
        </EditorLayout>
      )}
    </AdminLayout>
  );
}
