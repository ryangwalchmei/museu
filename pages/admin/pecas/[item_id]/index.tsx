import { useRouter } from "next/router";
import { adminContextReturn } from "lib/admin/navigation";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import CollectionItemDetails from "components/admin/collection-item-details";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps, CollectionItemRecord } from "lib/admin/types";
import requireAdmin from "lib/require-admin";
import collectionItem from "models/core/collection-item";
import styles from "styles/admin.module.css";
import { itemLink } from "lib/item-link";

type ItemDetailsPageProps = AdminPageProps & {
  collectionItem: CollectionItemRecord | null;
  shareUrl?: string;
  parent?: Pick<CollectionItemRecord, "id" | "title" | "record_code"> | null;
};
export const getServerSideProps: GetServerSideProps<
  ItemDetailsPageProps
> = async (context) => {
  const access = await requireAdmin("read:collection_items")(context);
  if (!("props" in access)) return access;
  const props = await access.props;
  if (!props.allowed) return { props: { ...props, collectionItem: null } };
  const id = String(context.params?.item_id);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    context.res.statusCode = 404;
    return { props: { ...props, collectionItem: null } };
  }
  try {
    const item = await collectionItem.findOneById(id);
    const parent = item.parent_item_id
      ? await collectionItem
          .findOneById(item.parent_item_id)
          .catch((error: unknown) => {
            if (error instanceof NotFoundError) return null;
            throw error;
          })
      : null;
    return {
      props: {
        ...props,
        shareUrl: itemLink(item.id),
        parent: parent
          ? {
              id: parent.id,
              title: parent.title,
              record_code: parent.record_code,
            }
          : null,
        collectionItem: {
          ...item,
          published_at: item.published_at?.toISOString() ?? null,
          created_at: item.created_at.toISOString(),
          updated_at: item.updated_at.toISOString(),
          deleted_at: item.deleted_at?.toISOString() ?? null,
        },
      },
    };
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    context.res.statusCode = 404;
    return { props: { ...props, collectionItem: null } };
  }
};

export default function ItemDetailsPage(props: ItemDetailsPageProps) {
  const router = useRouter();
  return (
    <AdminLayout
      {...props}
      title={props.collectionItem?.title ?? "Consultar item"}
      section="collection_items"
    >
      <Link
        href={adminContextReturn(router.query.retorno, "/admin/pecas")}
        className={styles.backLink}
      >
        Voltar à consulta anterior
      </Link>
      {props.collectionItem ? (
        <CollectionItemDetails
          key={props.collectionItem.id}
          item={props.collectionItem}
          items={props.parent ? [props.parent] : []}
          features={props.viewer.features}
          shareUrl={props.shareUrl!}
        />
      ) : (
        <section className={`${styles.panel} ${styles.empty}`}>
          <h1>Item não encontrado</h1>
          <p>
            Este item não existe ou foi removido. Consulte a listagem do acervo.
          </p>
        </section>
      )}
    </AdminLayout>
  );
}
