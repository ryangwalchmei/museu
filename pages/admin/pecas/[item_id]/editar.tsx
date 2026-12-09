import { useRouter } from "next/router";
import { adminReturnPath } from "lib/admin/navigation";
import AuditHistoryLink from "components/admin/audit-history-link";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import CollectionItemForm from "components/admin/collection-item-form";
import CollectionItemGuidance from "components/admin/collection-item-guidance";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps, CollectionItemRecord } from "lib/admin/types";
import requireAdmin from "lib/require-admin";
import collectionItem from "models/core/collection-item";
import styles from "styles/admin.module.css";

type EditCollectionItemProps = AdminPageProps & {
  collectionItem: CollectionItemRecord | null;
};
export const getServerSideProps: GetServerSideProps<
  EditCollectionItemProps
> = async (context) => {
  const access = await requireAdmin("update:collection_items")(context);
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
    return {
      props: {
        ...props,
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

export default function EditCollectionItemPage(props: EditCollectionItemProps) {
  const router = useRouter();
  return (
    <AdminLayout {...props} title="Editar item" section="collection_items">
      <Link
        href={adminReturnPath(router.query.retorno, "/admin/pecas")}
        className={styles.backLink}
      >
        <AdminIcon name="back" />
        Voltar para itens
      </Link>
      {props.collectionItem ? (
        <>
          <div className={styles.pageHeading}>
            <div>
              <p className={styles.eyebrow}>ACERVO MUSEOLÓGICO</p>
              <h1>Editar item</h1>
              <p>
                Atualize a identificação, a catalogação e a publicação do item.
              </p>
            </div>
            <AuditHistoryLink
              entity="collection_items"
              id={props.collectionItem.id}
              allowed={props.viewer.features.includes("read:audit_events")}
            />
          </div>
          <div className={styles.formGrid}>
            <div className={styles.itemEditorSections}>
              <CollectionItemForm
                key={props.collectionItem.id}
                item={props.collectionItem}
                features={props.viewer.features}
              />
              {props.viewer.features.some((feature) =>
                ["read:item_identifiers", "create:item_identifiers"].includes(
                  feature,
                ),
              ) && (
                <aside className={styles.identifierPanel}>
                  <h2>Outros identificadores</h2>
                  <p>
                    Códigos antigos e referências externas são gerenciados em
                    uma área própria do item.
                  </p>
                  <p>Salve as alterações deste formulário antes de sair.</p>
                  <Link
                    href={`/admin/pecas/${props.collectionItem.id}/identificadores`}
                    className={styles.secondaryButton}
                  >
                    Acessar identificadores
                  </Link>
                </aside>
              )}
            </div>
            <CollectionItemGuidance />
          </div>
        </>
      ) : (
        <section className={`${styles.panel} ${styles.empty}`}>
          <span className={styles.emptyIcon}>
            <AdminIcon name="collections" />
          </span>
          <h1>Item não encontrado</h1>
          <p>
            Este item não existe ou foi removido. Consulte a listagem do acervo.
          </p>
          <Link
            href={adminReturnPath(router.query.retorno, "/admin/pecas")}
            className={styles.primaryButton}
          >
            Consultar itens
          </Link>
        </section>
      )}
    </AdminLayout>
  );
}
