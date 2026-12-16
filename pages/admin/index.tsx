import { useRouter } from "next/router";
import ui from "styles/admin-overview.module.css";
import { useState } from "react";
import CollectionDetailsDialog from "components/admin/collection-details-dialog";
import MediaPreviewDialog from "components/admin/media-preview-dialog";
import DocumentDetailsDialog from "components/admin/document-details-dialog";
import Link from "next/link";
import AdminLayout from "components/admin/admin-layout";
import AdminIcon from "components/admin/icons";
import useCollections from "hooks/use-collections";
import useMedia from "hooks/use-media";
import useCollectionItems from "hooks/use-collection-items";
import useDocuments from "hooks/use-documents";
import requireAdmin from "lib/require-admin";
import { formatCollectionDate } from "lib/admin/client";
import {
  canViewCollections,
  canViewCollectionItems,
  canViewMedia,
  canViewDocuments,
  canViewCategories,
  canViewLocations,
  canViewAgents,
  canViewMaterials,
  canViewUsers,
  type AdminPageProps,
  type CollectionRecord,
  type MediaRecord,
  type DocumentRecord,
} from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin();

export default function AdminOverview(props: AdminPageProps) {
  const router = useRouter();
  const [selected, setSelected] = useState<
    | { kind: "collection"; item: CollectionRecord }
    | { kind: "media"; item: MediaRecord }
    | { kind: "document"; item: DocumentRecord }
    | null
  >(null);
  const [recentFilter, setRecentFilter] = useState("all");
  const features = props.viewer.features;
  const showCollections = props.allowed && canViewCollections(features);
  const showMedia = props.allowed && canViewMedia(features);
  const showDocuments = props.allowed && canViewDocuments(features);
  const collections = useCollections(showCollections);
  const media = useMedia(showMedia);
  const documents = useDocuments(showDocuments);
  const showItems = props.allowed && canViewCollectionItems(features);
  const collectionItems = useCollectionItems(showItems);

  const modules = [
    {
      visible: showItems,
      label: "Itens do acervo",
      key: "items",
      icon: "collections" as const,
      href: "/admin/pecas",
      count: collectionItems.collectionItems.length,
      details: [
        {
          label: "Rascunhos",
          count: collectionItems.collectionItems.filter(
            (item) => item.publication_status === "draft",
          ).length,
        },
        {
          label: "Publicados e ativos",
          count: collectionItems.collectionItems.filter(
            (item) => item.publication_status === "published" && item.is_active,
          ).length,
        },
      ],
      ...collectionItems,
    },
    {
      visible: showCollections,
      label: "Coleções",
      key: "collections",
      icon: "collections" as const,
      href: "/admin/colecoes",
      count: collections.collections.length,
      details: [
        {
          label: "Ativas",
          count: collections.collections.filter((item) => item.is_active)
            .length,
        },
        {
          label: "Inativas",
          count: collections.collections.filter((item) => !item.is_active)
            .length,
        },
      ],
      ...collections,
    },
    {
      visible: showMedia,
      label: "Mídias",
      key: "media",
      icon: "media" as const,
      href: "/admin/midias",
      count: media.media.length,
      details: [
        {
          label: "Imagens",
          count: media.media.filter((item) => item.media_type === "image")
            .length,
        },
        {
          label: "Áudios",
          count: media.media.filter((item) => item.media_type === "audio")
            .length,
        },
        {
          label: "Vídeos",
          count: media.media.filter((item) => item.media_type === "video")
            .length,
        },
      ],
      ...media,
    },
    {
      visible: showDocuments,
      label: "Documentos",
      key: "documents",
      icon: "documents" as const,
      href: "/admin/documentos",
      count: documents.documents.length,
      details: [
        {
          label: "Internos",
          count: documents.documents.filter(
            (item) => item.access_level === "internal",
          ).length,
        },
        {
          label: "Restritos",
          count: documents.documents.filter(
            (item) => item.access_level === "restricted",
          ).length,
        },
        {
          label: "Públicos",
          count: documents.documents.filter(
            (item) => item.access_level === "public",
          ).length,
        },
      ],
      ...documents,
    },
  ].filter((item) => item.visible);
  const actions = [
    {
      visible:
        props.allowed &&
        features.includes("read:loans") &&
        features.includes("create:loans"),
      label: "Registrar empréstimo",
      href: "/admin/emprestimos/novo",
      icon: "documents" as const,
    },
    {
      visible:
        props.allowed &&
        features.includes("read:exhibitions") &&
        features.includes("create:exhibitions"),
      label: "Cadastrar exposição",
      href: "/admin/exposicoes/nova",
      icon: "documents" as const,
    },
    {
      visible:
        props.allowed &&
        features.includes("read:acquisitions") &&
        features.includes("create:acquisitions"),
      label: "Registrar aquisição",
      href: "/admin/aquisicoes/nova",
      icon: "documents" as const,
    },
    {
      visible:
        props.allowed &&
        features.includes("read:entry_records") &&
        features.includes("create:entry_records"),
      label: "Registrar entrada",
      href: "/admin/entradas/nova",
      icon: "documents" as const,
    },
    {
      visible: showItems && features.includes("create:collection_items"),
      label: "Cadastrar item",
      href: "/admin/pecas/novo",
      icon: "collections" as const,
    },
    {
      visible: showCollections && features.includes("create:collections"),
      label: "Cadastrar coleção",
      href: "/admin/colecoes/nova",
      icon: "collections" as const,
    },
    {
      visible: showMedia && features.includes("create:media"),
      label: "Enviar mídia",
      href: "/admin/midias/nova",
      icon: "upload" as const,
    },
    {
      visible: showDocuments && features.includes("create:documents"),
      label: "Cadastrar documento",
      href: "/admin/documentos/novo",
      icon: "documents" as const,
    },
  ].filter((item) => item.visible);
  const otherModules = [
    {
      visible: features.includes("read:acquisitions"),
      label: "Aquisições",
      href: "/admin/aquisicoes",
    },
    {
      visible: features.includes("read:roles"),
      label: "Papéis e permissões",
      href: "/admin/papeis",
    },
    {
      visible: features.includes("create:user"),
      label: "Convites",
      href: "/admin/convites",
    },
    {
      visible: features.includes("read:audit_events"),
      label: "Auditoria",
      href: "/admin/auditoria",
    },
    {
      visible: features.includes("read:loans"),
      label: "Empréstimos",
      href: "/admin/emprestimos",
    },
    {
      visible: features.includes("read:exhibitions"),
      label: "Exposições",
      href: "/admin/exposicoes",
    },
    {
      visible: features.includes("read:entry_records"),
      label: "Entradas",
      href: "/admin/entradas",
    },
    {
      visible: canViewCategories(features),
      label: "Categorias",
      href: "/admin/categorias",
    },
    {
      visible: canViewLocations(features),
      label: "Localizações",
      href: "/admin/localizacoes",
    },
    {
      visible: canViewAgents(features),
      label: "Agentes",
      href: "/admin/agentes",
    },
    {
      visible: canViewMaterials(features),
      label: "Materiais",
      href: "/admin/materiais",
    },
    {
      visible: canViewUsers(features),
      label: "Usuários",
      href: "/admin/usuarios",
    },
  ].filter((item) => props.allowed && item.visible);
  const activeFilter = modules.some((item) => item.key === recentFilter)
    ? recentFilter
    : "all";
  const recentModules = modules.filter(
    (item) => activeFilter === "all" || item.key === activeFilter,
  );
  const recent = [
    ...(showItems && !collectionItems.error
      ? collectionItems.collectionItems.map((item) => ({
          id: item.id,
          name: item.title,
          date: item.created_at,
          type: "Item",
          key: "items",
          icon: "collections" as const,
          open: () => {
            void router.push(`/admin/pecas/${encodeURIComponent(item.id)}`);
          },
        }))
      : []),
    ...(showCollections && !collections.error
      ? collections.collections.map((item) => ({
          id: item.id,
          name: item.name,
          date: item.created_at,
          type: "Coleção",
          key: "collections",
          icon: "collections" as const,
          open: () => setSelected({ kind: "collection", item }),
        }))
      : []),
    ...(showMedia && !media.error
      ? media.media.map((item) => ({
          id: item.id,
          name: item.original_filename,
          date: item.created_at,
          type: "Mídia",
          key: "media",
          icon: "media" as const,
          open: () => setSelected({ kind: "media", item }),
        }))
      : []),
    ...(showDocuments && !documents.error
      ? documents.documents.map((item) => ({
          id: item.id,
          name: item.title,
          date: item.created_at,
          type: "Documento",
          key: "documents",
          icon: "documents" as const,
          open: () => setSelected({ kind: "document", item }),
        }))
      : []),
  ]
    .filter((item) => activeFilter === "all" || item.key === activeFilter)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, 6);
  const loading = recentModules.some((item) => item.loading);
  const failed = recentModules.some((item) => item.error);
  const refreshing = modules.some((item) => item.loading);
  const refreshFailed = modules.some((item) => item.error);
  const lastUpdated =
    modules.length && modules.every((item) => item.lastUpdated !== null)
      ? Math.min(...modules.map((item) => item.lastUpdated!))
      : null;
  function refreshOverview() {
    if (refreshing) return;
    modules.forEach((item) => item.reload());
  }
  return (
    <AdminLayout {...props} title="Visão geral" section="overview">
      {selected?.kind === "collection" && showCollections && (
        <CollectionDetailsDialog
          canReadAudit={props.viewer.features.includes("read:audit_events")}
          item={selected.item}
          onClose={() => setSelected(null)}
        />
      )}
      {selected?.kind === "media" && showMedia && (
        <MediaPreviewDialog
          item={selected.item}
          onClose={() => setSelected(null)}
        />
      )}
      {selected?.kind === "document" && showDocuments && (
        <DocumentDetailsDialog
          item={selected.item}
          features={features}
          onClose={() => setSelected(null)}
        />
      )}
      <div className={`${styles.pageHeading} ${ui.hero}`}>
        <div>
          <p className={styles.eyebrow}>GESTÃO DO ACERVO</p>
          <h1>Visão geral do museu</h1>
          <p>
            Bem-vindo, {props.viewer.username}. Acompanhe os registros e
            encontre o que precisa para trabalhar.
          </p>
        </div>
      </div>
      {!!modules.length && (
        <div className={ui.refresh}>
          <p role="status">
            {refreshing ? (
              "Atualizando dados…"
            ) : refreshFailed ? (
              "Atualização incompleta. Confira os módulos abaixo."
            ) : lastUpdated !== null ? (
              <>
                Última atualização:{" "}
                <time dateTime={new Date(lastUpdated).toISOString()}>
                  {new Intl.DateTimeFormat("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "medium",
                  }).format(lastUpdated)}
                </time>
              </>
            ) : (
              "Aguardando atualização."
            )}
          </p>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={refreshOverview}
            disabled={refreshing}
          >
            {refreshing ? "Atualizando…" : "Atualizar"}
          </button>
        </div>
      )}
      {!!modules.length && (
        <section className={ui.stats} aria-label="Resumo do acervo">
          {modules.map((item) => (
            <article
              key={item.label}
              className={`${styles.statCard} ${ui.statCard}`}
              aria-busy={item.loading}
            >
              <div>
                <span>{item.label}</span>
                <AdminIcon name={item.icon} />
              </div>
              <strong>
                {(item.loading && item.lastUpdated === null) || item.error
                  ? "—"
                  : item.count}
              </strong>
              {item.error ? (
                <div className={styles.overviewCardError} role="alert">
                  <span>{item.error}</span>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={item.reload}
                  >
                    Tentar novamente
                  </button>
                </div>
              ) : (
                <small>
                  {item.loading
                    ? item.lastUpdated === null
                      ? "Carregando…"
                      : "Atualizando…"
                    : "Registros cadastrados"}
                </small>
              )}
              {item.lastUpdated !== null && !item.error && (
                <dl
                  className={styles.overviewBreakdown}
                  aria-label={`Distribuição de ${item.label.toLowerCase()}`}
                >
                  {item.details.map((detail) => (
                    <div key={detail.label}>
                      <dt>{detail.label}</dt>
                      <dd>{detail.count}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <Link className={styles.overviewCardLink} href={item.href}>
                Ver {item.label.toLowerCase()}
                <AdminIcon name="arrow" />
              </Link>
            </article>
          ))}
        </section>
      )}
      {!!actions.length && (
        <section className={ui.actions} aria-label="Atalhos de trabalho">
          <div className={ui.sectionHeading}>
            <h2>Comece uma tarefa</h2>
            <p>Atalhos para os registros que fazem parte do seu trabalho.</p>
          </div>
          {actions.map((item) => (
            <Link key={item.href} href={item.href} className={ui.action}>
              <AdminIcon name={item.icon} />
              <span>{item.label}</span>
              <AdminIcon name="arrow" />
            </Link>
          ))}
        </section>
      )}
      {!!modules.length && (
        <section className={ui.panel}>
          <div className={styles.panelHeading}>
            <div>
              <h2>Cadastros recentes</h2>
              <p>Os últimos registros dos módulos que você pode consultar.</p>
            </div>
          </div>
          <div
            className={`${styles.filters} ${styles.overviewFilters}`}
            role="group"
            aria-label="Filtrar cadastros recentes"
          >
            {[{ key: "all", label: "Todos" }, ...modules].map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={activeFilter === item.key}
                aria-controls="overview-recent-results"
                onClick={() => setRecentFilter(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div
            id="overview-recent-results"
            aria-live="polite"
            aria-busy={loading}
          >
            {loading && recent.length === 0 ? (
              <p className={styles.overviewMessage} role="status">
                Carregando cadastros recentes…
              </p>
            ) : (
              <>
                {failed && (
                  <p className={styles.overviewMessage} role="status">
                    {activeFilter === "all"
                      ? "O resumo está incompleto. Tente carregar novamente os módulos indicados acima."
                      : "Não foi possível carregar os registros deste módulo. Use Tentar novamente no cartão acima."}
                  </p>
                )}
                {recent.length ? (
                  <ul className={ui.recent}>
                    {recent.map((item) => (
                      <li key={`${item.type}-${item.id}`}>
                        <span className={styles.overviewRecordIcon}>
                          <AdminIcon name={item.icon} />
                        </span>
                        <div>
                          <strong>{item.name}</strong>
                          <span>
                            {item.type} · {formatCollectionDate(item.date)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={item.open}
                          className={styles.overviewOpenButton}
                          aria-label={`Consultar ${item.type.toLowerCase()} ${item.name}`}
                          aria-haspopup={
                            item.type === "Item" ? undefined : "dialog"
                          }
                        >
                          Consultar
                          <AdminIcon name="arrow" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  !failed && (
                    <p className={styles.overviewMessage}>
                      {activeFilter === "all"
                        ? "Ainda não há registros nesses módulos."
                        : "Ainda não há registros neste módulo."}
                    </p>
                  )
                )}
              </>
            )}
          </div>
        </section>
      )}
      {!!otherModules.length && (
        <section
          className={ui.directories}
          aria-label="Cadastros e administração"
        >
          <h2>
            {modules.length ? "Cadastros e administração" : "Seus módulos"}
          </h2>
          <p>Consulte os módulos disponíveis para sua conta.</p>
          <div className={ui.actions}>
            {otherModules.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={styles.secondaryButton}
              >
                {item.label}
                <AdminIcon name="arrow" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </AdminLayout>
  );
}
