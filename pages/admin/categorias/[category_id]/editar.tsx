import EditorLayout from "components/admin/editor-layout";
import AuditHistoryLink from "components/admin/audit-history-link";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import CategoryForm, { editorSections } from "components/admin/category-form";
import CategoryGuidance from "components/admin/category-guidance";
import type { AdminPageProps, CategoryRecord } from "lib/admin/types";
import requireAdmin from "lib/require-admin";
import category from "models/core/category";
import styles from "styles/admin.module.css";

type EditCategoryProps = AdminPageProps & {
  category: CategoryRecord | null;
};

export const getServerSideProps: GetServerSideProps<EditCategoryProps> = async (
  context,
) => {
  const access = await requireAdmin("update:categories")(context);
  if (!("props" in access)) return access;
  const props = await access.props;
  if (!props.allowed) return { props: { ...props, category: null } };

  const id = String(context.params?.category_id);
  const validId =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const item = validId ? await category.findOneById(id) : undefined;
  if (!item) {
    context.res.statusCode = 404;
    return { props: { ...props, category: null } };
  }
  return {
    props: {
      ...props,
      category: {
        id: item.id,
        code: item.code,
        parent_id: item.parent_id,
        name: item.name,
        description: item.description,
        is_active: item.is_active,
        created_at: item.created_at.toISOString(),
        updated_at: item.updated_at.toISOString(),
      },
    },
  };
};

export default function EditCategoryPage(props: EditCategoryProps) {
  return (
    <AdminLayout {...props} title="Editar categoria" section="categories">
      <Link href="/admin/categorias" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para categorias
      </Link>
      {props.category ? (
        <>
          <div className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
              <h1>Editar categoria</h1>
              <p>
                Atualize as informações que identificam esta classificação no
                acervo.
              </p>
            </div>
            <AuditHistoryLink
              entity="categories"
              id={props.category.id}
              allowed={props.viewer.features.includes("read:audit_events")}
            />
          </div>
          <EditorLayout
            title="Revise a classificação"
            description="Confira o nome, a categoria superior e a disponibilidade para novos vínculos."
            sections={editorSections}
            guidance={<CategoryGuidance />}
            record={{
              name: props.category.name,
              detail: props.category.code,
              created_at: props.category.created_at,
              updated_at: props.category.updated_at,
            }}
          >
            <CategoryForm
              enhanced
              key={props.category.id}
              category={props.category}
            />
          </EditorLayout>
        </>
      ) : (
        <section className={`${styles.panel} ${styles.empty}`}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="categories" />
          </span>
          <h1>Categoria não encontrada</h1>
          <p>
            Esta categoria não existe ou foi removida. Consulte a listagem para
            encontrar outra categoria.
          </p>
          <Link href="/admin/categorias" className={styles.primaryButton}>
            Consultar categorias
          </Link>
        </section>
      )}
    </AdminLayout>
  );
}
