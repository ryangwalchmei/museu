import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import ItemIdentifiersPanel from "components/admin/item-identifiers-panel";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps } from "lib/admin/types";
import requireAdmin from "lib/require-admin";
import collectionItem from "models/core/collection-item";
import styles from "styles/admin.module.css";
import ui from "styles/item-identifiers.module.css";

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
      <Link
        href={props.item ? `/admin/pecas/${props.item.id}` : "/admin/pecas"}
        className={styles.backLink}
      >
        <AdminIcon name="back" />
        {props.item
          ? "Voltar para a ficha do item"
          : "Voltar para itens do acervo"}
      </Link>
      {props.item ? (
        <>
          <div className={`${styles.pageHeading} ${ui.heading}`}>
            <div>
              <p className={styles.eyebrow}>REFERÊNCIAS DO ACERVO</p>
              <h1>Identificadores do item</h1>
              <p>
                Reúna códigos antigos e referências que ajudam a reconhecer este
                item.
              </p>
            </div>
            {props.viewer.features.includes("update:collection_items") && (
              <Link
                href={`/admin/pecas/${props.item.id}/editar`}
                className={styles.secondaryButton}
              >
                <AdminIcon name="edit" />
                Editar item
              </Link>
            )}
          </div>
          <section className={ui.identity} aria-label="Item e código principal">
            <div className={ui.itemName}>
              <span className={ui.itemIcon}>
                <AdminIcon name="collections" />
              </span>
              <div>
                <p>ITEM DO ACERVO</p>
                <h2>{props.item.title}</h2>
              </div>
            </div>
            <div className={ui.mainCode}>
              <span>Código de registro</span>
              <strong>{props.item.record_code}</strong>
              <small>
                <AdminIcon name="lock" />
                Permanente · gerado pelo museu
              </small>
            </div>
            <p className={ui.identityNote}>
              Os identificadores abaixo complementam o registro principal, que
              permanece o mesmo.
            </p>
          </section>
          <ItemIdentifiersPanel
            key={props.item.id}
            itemId={props.item.id}
            features={props.viewer.features}
          />
        </>
      ) : (
        <section className={`${styles.panel} ${styles.empty}`}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="collections" />
          </span>
          <h1>Item não encontrado</h1>
          <p>Consulte a listagem para selecionar um item existente.</p>
          <Link href="/admin/pecas" className={styles.primaryButton}>
            Consultar itens
          </Link>
        </section>
      )}
    </AdminLayout>
  );
}
