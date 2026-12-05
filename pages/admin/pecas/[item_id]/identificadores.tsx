import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import ItemIdentifiersPanel from "components/admin/item-identifiers-panel";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps } from "lib/admin/types";
import requireAdmin from "lib/require-admin";
import collectionItem from "models/core/collection-item";
import styles from "styles/admin.module.css";

type IdentifiersPageProps = AdminPageProps & {
  item: { id: string; title: string; record_code: string } | null;
};

export const getServerSideProps: GetServerSideProps<
  IdentifiersPageProps
> = async (context) => {
  const access = await requireAdmin("read:collection_items")(context);
  if (!("props" in access)) return access;
  const props = await access.props;
  const allowed =
    props.allowed &&
    props.viewer.features.some((feature) =>
      ["read:item_identifiers", "create:item_identifiers"].includes(feature),
    );
  if (!allowed) {
    context.res.statusCode = 403;
    return { props: { ...props, allowed: false, item: null } };
  }

  const id = String(context.params?.item_id);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    context.res.statusCode = 404;
    return { props: { ...props, item: null } };
  }

  try {
    const item = await collectionItem.findOneById(id);
    return {
      props: {
        ...props,
        item: { id: item.id, title: item.title, record_code: item.record_code },
      },
    };
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    context.res.statusCode = 404;
    return { props: { ...props, item: null } };
  }
};

export default function ItemIdentifiersPage(props: IdentifiersPageProps) {
  return (
    <AdminLayout
      {...props}
      title="Outros identificadores"
      section="collection_items"
    >
      <Link href="/admin/pecas" className={styles.backLink}>
        Voltar para itens do acervo
      </Link>
      {props.item ? (
        <>
          <div className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>
                ITEM DO ACERVO · {props.item.record_code}
              </p>
              <h1>{props.item.title}</h1>
              <p>
                Identificadores complementares ao código de registro automático.
              </p>
            </div>
          </div>
          <ItemIdentifiersPanel
            key={props.item.id}
            itemId={props.item.id}
            features={props.viewer.features}
          />
        </>
      ) : (
        <section className={styles.panel}>
          <h1>Item não encontrado</h1>
          <p>Consulte a listagem para selecionar um item existente.</p>
        </section>
      )}
    </AdminLayout>
  );
}
