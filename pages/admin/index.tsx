import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import {
  CollectionEmpty,
  CollectionError,
  CollectionLoading,
  CollectionStats,
  CollectionTable,
} from "components/admin/collection-ui";
import useCollections from "hooks/use-collections";
import requireAdmin from "lib/require-admin";
import {
  canViewCollections,
  canViewCategories,
  canViewLocations,
  canViewAgents,
  canViewMaterials,
  canViewMedia,
  canViewDocuments,
  type AdminPageProps,
} from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps: import("next").GetServerSideProps<
  AdminPageProps
> = async (context) => {
  const access = await requireAdmin()(context);
  if (!("props" in access)) return access;
  const props = await access.props;
  if (props.allowed && !canViewCollections(props.viewer.features)) {
    return {
      redirect: {
        destination: canViewCategories(props.viewer.features)
          ? "/admin/categorias"
          : canViewLocations(props.viewer.features)
            ? "/admin/localizacoes"
            : canViewAgents(props.viewer.features)
              ? "/admin/agentes"
              : canViewMaterials(props.viewer.features)
                ? "/admin/materiais"
                : canViewMedia(props.viewer.features)
                  ? "/admin/midias"
                  : canViewDocuments(props.viewer.features)
                    ? "/admin/documentos"
                    : "/admin/usuarios",
        permanent: false,
      },
    };
  }
  return { props };
};

export default function AdminOverview(props: AdminPageProps) {
  const { collections, loading, error, reload } = useCollections(props.allowed);
  const canCreate = props.viewer.features.includes("create:collections");
  return (
    <AdminLayout {...props} title="Visão geral" section="overview">
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>
            CUIDAR DO PRESENTE. PRESERVAR A HISTÓRIA.
          </p>
          <h1>Um olhar sobre o acervo.</h1>
          <p>
            Bem-vindo, {props.viewer.username}. Acompanhe a organização das
            coleções do museu.
          </p>
        </div>
        {canCreate && (
          <Link href="/admin/colecoes/nova" className={styles.primaryButton}>
            <AdminIcon name="plus" />
            Nova coleção
          </Link>
        )}
      </div>
      <CollectionStats
        collections={collections}
        loading={loading}
        failed={!!error}
      />
      <div className={styles.overviewGrid}>
        <section className={styles.panel}>
          <div className={styles.panelHeading}>
            <div>
              <h2>Coleções recentes</h2>
              <p>Os últimos conjuntos cadastrados no museu.</p>
            </div>
            <Link href="/admin/colecoes" className={styles.textLink}>
              Ver todas
              <AdminIcon name="arrow" />
            </Link>
          </div>
          {loading ? (
            <CollectionLoading />
          ) : error ? (
            <CollectionError message={error} onRetry={reload} />
          ) : collections.length ? (
            <CollectionTable
              canEdit={props.viewer.features.includes("update:collections")}
              items={collections.slice(0, 5)}
            />
          ) : (
            <CollectionEmpty canCreate={canCreate} />
          )}
        </section>
        <aside className={styles.editorialCard}>
          <span className={styles.editorialIcon}>
            <AdminIcon name="museum" />
          </span>
          <p className={styles.eyebrow}>CADA CONJUNTO, UMA HISTÓRIA</p>
          <h2>Organizar também é preservar.</h2>
          <p>
            As coleções conectam objetos, contextos e memórias. Um nome claro e
            uma boa descrição ajudam a equipe a cuidar de cada conjunto.
          </p>
          <div className={styles.editorialLine} />
          <Link href="/admin/colecoes" className={styles.textLink}>
            Gerenciar coleções
            <AdminIcon name="arrow" />
          </Link>
        </aside>
      </div>
    </AdminLayout>
  );
}
