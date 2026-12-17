import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import AuditHistoryLink from "components/admin/audit-history-link";
import ExhibitionForm, {
  editorSections,
} from "components/admin/exhibition-form";
import EditorLayout from "components/admin/editor-layout";
import ExhibitionGuidance from "components/admin/exhibition-guidance";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps } from "lib/admin/types";
import {
  exhibitionStatusLabels,
  type ExhibitionView,
} from "lib/admin/exhibitions";
import requireAdmin from "lib/require-admin";
import exhibition from "models/core/exhibition";
import styles from "styles/admin.module.css";

type EditExhibitionProps = AdminPageProps & { entry: ExhibitionView | null };

export const getServerSideProps: GetServerSideProps<
  EditExhibitionProps
> = async (context) => {
  const access = await requireAdmin("update:exhibitions")(context);
  if (!("props" in access)) return access;
  const props = await access.props;
  if (!props.allowed) return { props: { ...props, entry: null } };
  const id = String(context.params?.exhibition_id);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    context.res.statusCode = 404;
    return { props: { ...props, entry: null } };
  }
  try {
    const entry = await exhibition.findOneById(id);
    return {
      props: {
        ...props,
        entry: {
          ...entry,
          created_at: entry.created_at.toISOString(),
          updated_at: entry.updated_at.toISOString(),
          deleted_at: entry.deleted_at?.toISOString() ?? null,
          cancelled_at: entry.cancelled_at?.toISOString() ?? null,
        },
      },
    };
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    context.res.statusCode = 404;
    return { props: { ...props, entry: null } };
  }
};

export default function EditExhibitionPage(props: EditExhibitionProps) {
  const editable =
    props.entry && ["draft", "scheduled"].includes(props.entry.status);
  return (
    <AdminLayout {...props} title="Editar exposição" section="exhibitions">
      <Link href="/admin/exposicoes" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para exposições
      </Link>
      {props.entry && editable ? (
        <>
          <div className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>PROCEDIMENTOS DO MUSEU</p>
              <h1>Editar exposição</h1>
              <p>{props.entry.code} · Atualize os dados do planejamento.</p>
            </div>
            <AuditHistoryLink
              entity="exhibitions"
              id={props.entry.id}
              allowed={props.viewer.features.includes("read:audit_events")}
            />
          </div>
          <EditorLayout
            title="Revise o planejamento"
            description="Salvar atualiza os dados. O agendamento e o cancelamento são ações separadas nos detalhes da exposição."
            sections={editorSections}
            record={{
              name: props.entry.code,
              detail: `${props.entry.title} · ${exhibitionStatusLabels[props.entry.status]}`,
              created_at: props.entry.created_at,
              updated_at: props.entry.updated_at,
            }}
            guidance={<ExhibitionGuidance />}
          >
            <ExhibitionForm
              key={props.entry.id}
              item={props.entry}
              features={props.viewer.features}
              enhanced
            />
          </EditorLayout>
        </>
      ) : (
        <section className={`${styles.panel} ${styles.empty}`}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="documents" />
          </span>
          <h1>
            {props.entry
              ? "Esta exposição não pode ser editada"
              : "Exposição não encontrada"}
          </h1>
          <p>
            {props.entry
              ? "Somente rascunhos e exposições agendadas podem ser alterados. Consulte a listagem para verificar a situação atual da exposição."
              : "Verifique o endereço ou consulte a listagem para encontrar outra exposição."}
          </p>
          <Link href="/admin/exposicoes" className={styles.primaryButton}>
            Consultar exposições
          </Link>
        </section>
      )}
    </AdminLayout>
  );
}
