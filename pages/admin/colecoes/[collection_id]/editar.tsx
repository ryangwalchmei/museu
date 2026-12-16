import AuditHistoryLink from "components/admin/audit-history-link";
import type { GetServerSideProps } from "next";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import CollectionForm from "components/admin/collection-form";
import { CollectionStatus } from "components/admin/collection-ui";
import { formatCollectionDate } from "lib/admin/client";
import { NotFoundError } from "infra/errors";
import type { AdminPageProps, CollectionRecord } from "lib/admin/types";
import requireAdmin from "lib/require-admin";
import collection from "models/core/collection";
import styles from "styles/admin.module.css";
import ui from "styles/collection-create.module.css";
import edit from "styles/collection-edit.module.css";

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
          <div className={`${styles.pageHeading} ${edit.heading}`}>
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
          <section className={edit.record} aria-label="Coleção em edição">
            <div className={edit.identity}>
              <span className={edit.recordIcon}>
                <AdminIcon name="collections" />
              </span>
              <div>
                <p className={styles.eyebrow}>COLEÇÃO EM EDIÇÃO</p>
                <h2>{props.collection.name}</h2>
                <div className={edit.status}>
                  <span>Situação salva</span>
                  <CollectionStatus active={props.collection.is_active} />
                </div>
              </div>
            </div>
            <dl className={edit.metadata}>
              <div>
                <dt>Cadastrada em</dt>
                <dd>
                  <time dateTime={props.collection.created_at}>
                    {formatCollectionDate(props.collection.created_at)}
                  </time>
                </dd>
              </div>
              <div>
                <dt>Última atualização</dt>
                <dd>
                  <time dateTime={props.collection.updated_at}>
                    {formatCollectionDate(props.collection.updated_at)}
                  </time>
                </dd>
              </div>
            </dl>
          </section>
          <div className={ui.layout}>
            <CollectionForm
              key={props.collection.id}
              collection={props.collection}
              guided
            />
            <aside className={ui.guide} aria-label="Orientações de edição">
              <nav aria-label="Seções da edição">
                <p className={styles.eyebrow}>NESTA EDIÇÃO</p>
                <a href="#collection-identification">
                  <span>01</span>
                  <div>
                    <strong>Identificação</strong>
                    <small>Nome e contexto do conjunto</small>
                  </div>
                  <AdminIcon name="chevron" />
                </a>
                <a href="#collection-situation">
                  <span>02</span>
                  <div>
                    <strong>Situação</strong>
                    <small>Disponibilidade para a equipe</small>
                  </div>
                  <AdminIcon name="chevron" />
                </a>
              </nav>
              <div className={ui.example}>
                <span className={ui.exampleIcon}>
                  <AdminIcon name="edit" />
                </span>
                <h2>Preserve o contexto</h2>
                <p>
                  Ao revisar a descrição, explique o tema, a origem e os
                  critérios que aproximam os itens desta coleção.
                </p>
              </div>
              <div className={ui.guideNote}>
                <AdminIcon name="info" />
                <div>
                  <h2>Situação e publicação</h2>
                  <p>
                    A situação ativa orienta o uso interno da coleção. A
                    publicação dos itens no catálogo é definida em cada
                    registro.
                  </p>
                </div>
              </div>
              <div className={ui.guideNote}>
                <AdminIcon name="check" />
                <div>
                  <h2>Conclua a revisão</h2>
                  <p>
                    Use “Salvar alterações” para aplicar a edição. Depois, você
                    voltará à listagem de coleções.
                  </p>
                </div>
              </div>
            </aside>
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
