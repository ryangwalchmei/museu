import EditorLayout from "components/admin/editor-layout";
import AuditHistoryLink from "components/admin/audit-history-link";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import MaterialForm, { editorSections } from "components/admin/material-form";
import MaterialGuidance from "components/admin/material-guidance";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps, MaterialRecord } from "lib/admin/types";
import requireAdmin from "lib/require-admin";
import material from "models/core/material";
import styles from "styles/admin.module.css";

type EditMaterialProps = AdminPageProps & {
  material: MaterialRecord | null;
};

export const getServerSideProps: GetServerSideProps<EditMaterialProps> = async (
  context,
) => {
  const access = await requireAdmin("update:materials")(context);
  if (!("props" in access)) return access;
  const props = await access.props;
  if (!props.allowed) return { props: { ...props, material: null } };

  const id = String(context.params?.material_id);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    context.res.statusCode = 404;
    return { props: { ...props, material: null } };
  }
  try {
    const item = await material.findOneById(id);
    return {
      props: {
        ...props,
        material: {
          id: item.id,
          name: item.name,
          reference_uri: item.reference_uri,
          description: item.description,
          is_active: item.is_active === true,
          created_at: item.created_at.toISOString(),
          updated_at: item.updated_at.toISOString(),
        },
      },
    };
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    context.res.statusCode = 404;
    return { props: { ...props, material: null } };
  }
};

export default function EditMaterialPage(props: EditMaterialProps) {
  return (
    <AdminLayout {...props} title="Editar material" section="materials">
      <Link href="/admin/materiais" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para materiais
      </Link>
      {props.material ? (
        <>
          <div className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
              <h1>Editar material</h1>
              <p>
                Atualize as informações que descrevem este material no acervo.
              </p>
            </div>
            <AuditHistoryLink
              entity="materials"
              id={props.material.id}
              allowed={props.viewer.features.includes("read:audit_events")}
            />
          </div>
          <EditorLayout
            title="Revise o vocabulário do acervo"
            description="Mantenha o nome, a descrição e a referência consistentes com os itens catalogados."
            sections={editorSections}
            guidance={<MaterialGuidance />}
            record={{
              name: props.material.name,
              detail: props.material.is_active
                ? "Material ativo"
                : "Material inativo",
              created_at: props.material.created_at,
              updated_at: props.material.updated_at,
            }}
          >
            <MaterialForm
              enhanced
              key={props.material.id}
              material={props.material}
            />
          </EditorLayout>
        </>
      ) : (
        <section className={`${styles.panel} ${styles.empty}`}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="materials" />
          </span>
          <h1>Material não encontrado</h1>
          <p>
            Este material não existe ou foi removido. Consulte a listagem para
            encontrar outro material.
          </p>
          <Link href="/admin/materiais" className={styles.primaryButton}>
            Consultar materiais
          </Link>
        </section>
      )}
    </AdminLayout>
  );
}
