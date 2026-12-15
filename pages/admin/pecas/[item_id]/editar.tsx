import { useRouter } from "next/router";
import { adminReturnPath } from "lib/admin/navigation";
import AuditHistoryLink from "components/admin/audit-history-link";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import CollectionItemForm from "components/admin/collection-item-form";
import { CollectionItemStatus } from "components/admin/collection-item-ui";
import { cataloguingLabels } from "lib/admin/collection-items";
import { formatCollectionDate } from "lib/admin/client";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps, CollectionItemRecord } from "lib/admin/types";
import requireAdmin from "lib/require-admin";
import collectionItem from "models/core/collection-item";
import styles from "styles/admin.module.css";
import formStyles from "styles/item-create.module.css";
import ui from "styles/item-edit.module.css";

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
  const item = props.collectionItem;
  const canReadItems = props.viewer.features.includes("read:collection_items");
  const canManageIdentifiers = props.viewer.features.some((feature) =>
    ["read:item_identifiers", "create:item_identifiers"].includes(feature),
  );
  return (
    <AdminLayout {...props} title="Editar item" section="collection_items">
      <Link
        href={adminReturnPath(router.query.retorno, "/admin/pecas")}
        className={styles.backLink}
      >
        <AdminIcon name="back" />
        Voltar para itens
      </Link>
      {item ? (
        <>
          <div className={`${styles.pageHeading} ${ui.heading}`}>
            <div>
              <p className={styles.eyebrow}>CATALOGAÇÃO DO ACERVO</p>
              <h1>Editar item</h1>
              <p>
                Revise as informações e salve para atualizar a ficha do acervo.
              </p>
            </div>
            {canReadItems && (
              <Link
                href={`/admin/pecas/${item.id}`}
                className={styles.secondaryButton}
              >
                <AdminIcon name="external" />
                Ver ficha do item
              </Link>
            )}
          </div>
          <section className={ui.record} aria-label="Registro atual">
            <div className={ui.identity}>
              <span className={ui.recordIcon}>
                <AdminIcon name="collections" />
              </span>
              <div>
                <p className={ui.code}>{item.record_code}</p>
                <h2>{item.title}</h2>
                <div className={ui.status}>
                  <CollectionItemStatus item={item} />
                  <span>
                    Catalogação{" "}
                    {cataloguingLabels[item.cataloguing_status].toLowerCase()}
                  </span>
                </div>
              </div>
            </div>
            <div className={ui.recordMeta}>
              <p>
                Última atualização{" "}
                <time dateTime={item.updated_at}>
                  {formatCollectionDate(item.updated_at)}
                </time>
              </p>
              <AuditHistoryLink
                entity="collection_items"
                id={item.id}
                allowed={props.viewer.features.includes("read:audit_events")}
              />
            </div>
          </section>
          <div className={formStyles.layout}>
            <CollectionItemForm
              key={item.id}
              item={item}
              features={props.viewer.features}
              guided
            />
            <aside
              className={formStyles.guide}
              aria-label="Orientações de edição"
            >
              <nav aria-label="Seções da edição">
                <p className={styles.eyebrow}>NESTA EDIÇÃO</p>
                <a href="#item-identification">
                  <span>01</span>
                  <div>
                    <strong>Identificação</strong>
                    <small>Nome, descrição e vínculos</small>
                  </div>
                  <AdminIcon name="chevron" />
                </a>
                <a href="#item-history">
                  <span>02</span>
                  <div>
                    <strong>História e produção</strong>
                    <small>Origem, período e contexto</small>
                  </div>
                  <AdminIcon name="chevron" />
                </a>
                <a href="#item-publication-section">
                  <span>03</span>
                  <div>
                    <strong>Catalogação e publicação</strong>
                    <small>Registro e acesso ao item</small>
                  </div>
                  <AdminIcon name="chevron" />
                </a>
              </nav>
              <div className={formStyles.guideNote}>
                <AdminIcon name="info" />
                <h2>Revise antes de salvar</h2>
                <p>
                  As alterações passam a valer ao salvar. Se o item estiver
                  ativo e publicado, os visitantes verão a ficha atualizada.
                </p>
              </div>
              {canManageIdentifiers && (
                <div className={ui.identifiers}>
                  <span className={ui.identifierIcon}>
                    <AdminIcon name="categories" />
                  </span>
                  <h2>Outros identificadores</h2>
                  <p>
                    Gerencie códigos antigos e referências externas na área
                    própria do item.
                  </p>
                  <Link
                    href={`/admin/pecas/${item.id}/identificadores`}
                    className={styles.secondaryButton}
                  >
                    Acessar identificadores
                    <AdminIcon name="arrow" />
                  </Link>
                  <small>
                    Salve suas alterações antes de abrir outra página.
                  </small>
                </div>
              )}
            </aside>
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
