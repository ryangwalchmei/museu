import AuditHistoryLink from "components/admin/audit-history-link";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import CollectionForm from "components/admin/collection-form";
import CollectionGuidance from "components/admin/collection-guidance";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps, CollectionRecord } from "lib/admin/types";
import requireAdmin from "lib/require-admin";
import collection from "models/core/collection";
import styles from "styles/admin.module.css";

type EditCollectionProps = AdminPageProps & {
  collection: CollectionRecord | null;
};

export const getServerSideProps: GetServerSideProps<
  EditCollectionProps
> = async (context) => {
  const access = await requireAdmin("update:collections")(context);
  if (!("props" in access)) return access;
  const props = await access.props;
  if (!props.allowed) return { props: { ...props, collection: null } };

  try {
    const item = await collection.findOneById(
      String(context.params?.collection_id),
    );
    return {
      props: {
        ...props,
        collection: {
          id: item.id,
          name: item.name,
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
    return { props: { ...props, collection: null } };
  }
};

export default function EditCollectionPage(props: EditCollectionProps) {
  return (
    <AdminLayout {...props} title="Editar coleção" section="collections">
      <Link href="/admin/colecoes" className={styles.backLink}>
        <AdminIcon name="back" />
        Voltar para coleções
      </Link>
      {props.collection ? (
        <>
          <div className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
              <h1>Editar coleção</h1>
              <p>
                Atualize as informações que identificam este conjunto no acervo.
              </p>
            </div>
            <AuditHistoryLink
              entity="collections"
              id={props.collection.id}
              allowed={props.viewer.features.includes("read:audit_events")}
            />
          </div>
          <div className={styles.formGrid}>
            <CollectionForm
              key={props.collection.id}
              collection={props.collection}
            />
            <CollectionGuidance />
          </div>
        </>
      ) : (
        <section className={`${styles.panel} ${styles.empty}`}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="collections" />
          </span>
          <h1>Coleção não encontrada</h1>
          <p>
            Esta coleção não existe ou foi removida. Consulte a listagem para
            encontrar outra coleção.
          </p>
          <Link href="/admin/colecoes" className={styles.primaryButton}>
            Consultar coleções
          </Link>
        </section>
      )}
    </AdminLayout>
  );
}
