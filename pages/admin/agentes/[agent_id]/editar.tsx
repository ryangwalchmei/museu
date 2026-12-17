import EditorLayout from "components/admin/editor-layout";
import AuditHistoryLink from "components/admin/audit-history-link";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import AgentForm, { editorSections } from "components/admin/agent-form";
import AgentGuidance from "components/admin/agent-guidance";
import type { AdminPageProps, AgentRecord } from "lib/admin/types";
import requireAdmin from "lib/require-admin";
import agent from "models/core/agent";
import styles from "styles/admin.module.css";

type EditAgentProps = AdminPageProps & {
  agent: AgentRecord | null;
};

export const getServerSideProps: GetServerSideProps<EditAgentProps> = async (
  context,
) => {
  const access = await requireAdmin("update:agents")(context);
  if (!("props" in access)) return access;
  const props = await access.props;
  if (!props.allowed) return { props: { ...props, agent: null } };

  const id = String(context.params?.agent_id);
  const validId =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const item = validId ? await agent.findOneById(id) : undefined;
  if (!item) {
    context.res.statusCode = 404;
    return { props: { ...props, agent: null } };
  }
  return {
    props: {
      ...props,
      agent: {
        id: item.id,
        agent_type: item.agent_type,
        name: item.name,
        alternative_names: item.alternative_names,
        biography: item.biography,
        start_year: item.start_year,
        end_year: item.end_year,
        date_description: item.date_description,
        email: item.email,
        phone: item.phone,
        address: item.address,
        website_url: item.website_url,
        internal_notes: item.internal_notes,
        is_active: item.is_active,
        created_at: item.created_at.toISOString(),
        updated_at: item.updated_at.toISOString(),
      },
    },
  };
};

export default function EditAgentPage(props: EditAgentProps) {
  return (
    <AdminLayout {...props} title="Editar agente" section="agents">
      <Link href="/admin/agentes" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para agentes
      </Link>
      {props.agent ? (
        <>
          <div className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
              <h1>Editar agente</h1>
              <p>
                Atualize as informações que descrevem este agente no acervo.
              </p>
            </div>
            <AuditHistoryLink
              entity="agents"
              id={props.agent.id}
              allowed={props.viewer.features.includes("read:audit_events")}
            />
          </div>
          <EditorLayout
            title="Mantenha a história atualizada"
            description="Revise os dados conhecidos e confira os contatos antes de salvar."
            sections={editorSections}
            guidance={<AgentGuidance />}
            record={{
              name: props.agent.name,
              detail: props.agent.is_active ? "Agente ativo" : "Agente inativo",
              created_at: props.agent.created_at,
              updated_at: props.agent.updated_at,
            }}
          >
            <AgentForm enhanced key={props.agent.id} agent={props.agent} />
          </EditorLayout>
        </>
      ) : (
        <section className={`${styles.panel} ${styles.empty}`}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="agents" />
          </span>
          <h1>Agente não encontrado</h1>
          <p>
            Este agente não existe ou foi removido. Consulte a listagem para
            encontrar outro agente.
          </p>
          <Link href="/admin/agentes" className={styles.primaryButton}>
            Consultar agentes
          </Link>
        </section>
      )}
    </AdminLayout>
  );
}
