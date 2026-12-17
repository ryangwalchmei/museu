import ui from "styles/admin-list-refresh.module.css";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState } from "react";
import AdminLayout from "components/admin/admin-layout";
import MediaPreviewDialog from "components/admin/media-preview-dialog";
import MediaDeleteDialog from "components/admin/media-delete-dialog";
import AdminIcon from "components/admin/icons";
import {
  MediaEmpty,
  MediaError,
  MediaLoading,
  MediaStats,
  MediaCollection,
} from "components/admin/media-ui";
import useMedia from "hooks/use-media";
import requireAdmin from "lib/require-admin";
import type { AdminPageProps, MediaRecord } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const getServerSideProps = requireAdmin("read:media");
const PAGE_SIZE = 9;
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export default function MediaPage(props: AdminPageProps) {
  const { media, loading, error, reload } = useMedia(props.allowed);
  const router = useRouter();
  const [deletingMedia, setDeletingMedia] = useState<MediaRecord | null>(null);
  const [deletedName, setDeletedName] = useState("");
  const headingRef = useRef<HTMLHeadingElement>(null);
  function refreshAfterDeletion() {
    setDeletingMedia(null);
    reload();
    requestAnimationFrame(() => headingRef.current?.focus());
  }
  const [preview, setPreview] = useState<MediaRecord | null>(null);
  const [type, setType] = useState("all");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [view, setView] = useState<"grid" | "list">("list");
  const [dismissed, setDismissed] = useState(false);
  const canCreate = props.viewer.features.includes("create:media");
  const filtered = media.filter(
    (item) =>
      (type === "all" || item.media_type === type) &&
      (filter === "all" ||
        item.publication_allowed === (filter === "published")) &&
      normalize(`${item.original_filename} ${item.credit_line || ""}`).includes(
        normalize(query.trim()),
      ),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pages);
  const items = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const active = media.filter((item) => item.publication_allowed).length;
  const filters = [
    { value: "all", label: "Todos", count: media.length },
    { value: "published", label: "Publicação permitida", count: active },
    {
      value: "private",
      label: "Privadas",
      count: media.length - active,
    },
  ];
  const created =
    !dismissed && media.some((item) => item.id === router.query.criada);

  const updated =
    !dismissed && media.some((item) => item.id === router.query.atualizada);

  return (
    <AdminLayout {...props} title="Mídias" section="media">
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>ORGANIZAÇÃO DO ACERVO</p>
          <h1 ref={headingRef} tabIndex={-1}>
            Mídias
          </h1>
          <p>
            Preserve imagens, áudios e vídeos que documentam a memória do
            acervo.
          </p>
        </div>
        {canCreate && (
          <Link href="/admin/midias/nova" className={styles.primaryButton}>
            <AdminIcon name="plus" />
            Enviar mídia
          </Link>
        )}
      </div>
      {preview && (
        <MediaPreviewDialog
          canReadAudit={props.viewer.features.includes("read:audit_events")}
          key={preview.id}
          item={preview}
          onClose={() => setPreview(null)}
        />
      )}
      {deletingMedia && (
        <MediaDeleteDialog
          key={deletingMedia.id}
          media={deletingMedia}
          onCancel={() => setDeletingMedia(null)}
          onRefresh={refreshAfterDeletion}
          onDeleted={() => {
            setDeletedName(deletingMedia.original_filename);
            setDismissed(true);
            refreshAfterDeletion();
          }}
        />
      )}
      {deletedName && (
        <div className={styles.successNotice} role="status">
          <AdminIcon name="check" />
          <span>Mídia “{deletedName}” excluída com sucesso.</span>
          <button
            type="button"
            className={styles.iconButton}
            aria-label="Fechar mensagem de exclusão"
            onClick={() => setDeletedName("")}
          >
            <AdminIcon name="close" />
          </button>
        </div>
      )}
      {(created || updated) && (
        <div className={styles.successNotice} role="status">
          <AdminIcon name="check" />
          <span>
            {updated
              ? "Mídia atualizada com sucesso."
              : "Mídia enviada com sucesso."}
          </span>
          <button
            className={styles.iconButton}
            aria-label="Fechar mensagem"
            onClick={() => setDismissed(true)}
          >
            <AdminIcon name="close" />
          </button>
        </div>
      )}
      <MediaStats items={media} loading={loading} failed={!!error} />
      <section className={ui.panel} aria-label="Biblioteca de mídias">
        <div className={styles.panelHeading}>
          <div>
            <h2>Biblioteca de mídias</h2>
            <p>Encontre arquivos e acompanhe suas condições de publicação.</p>
          </div>
          <button
            className={styles.iconButton}
            aria-label="Atualizar mídias"
            title="Atualizar mídias"
            onClick={reload}
            disabled={loading}
          >
            <AdminIcon name="refresh" />
          </button>
        </div>
        <div className={`${styles.toolbar} ${ui.catalogToolbar}`}>
          <div
            className={styles.filters}
            role="group"
            aria-label="Filtrar por situação"
          >
            {filters.map((option) => (
              <button
                key={option.value}
                aria-pressed={filter === option.value}
                onClick={() => {
                  setFilter(option.value);
                  setPage(1);
                }}
              >
                {option.label}
                <span>{loading || error ? "—" : option.count}</span>
              </button>
            ))}
          </div>
          <div className={styles.search}>
            <AdminIcon name="search" />
            <input
              type="search"
              aria-label="Buscar mídias"
              placeholder="Buscar por arquivo ou crédito…"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(1);
              }}
            />
          </div>
        </div>
        <div className={`${styles.mediaDisplayToolbar} ${ui.catalogToolbar}`}>
          <div className={styles.locationTypeFilter}>
            <label htmlFor="media-type-filter">Tipo de arquivo</label>
            <select
              id="media-type-filter"
              value={type}
              onChange={(event) => {
                setType(event.target.value);
                setPage(1);
              }}
            >
              <option value="all">Todos os tipos</option>
              <option value="image">Imagens</option>
              <option value="audio">Áudios</option>
              <option value="video">Vídeos</option>
            </select>
          </div>
          <div
            className={styles.mediaViewToggle}
            role="group"
            aria-label="Visualização das mídias"
          >
            <button
              type="button"
              aria-pressed={view === "grid"}
              onClick={() => setView("grid")}
            >
              <AdminIcon name="overview" /> Grade
            </button>
            <button
              type="button"
              aria-pressed={view === "list"}
              onClick={() => setView("list")}
            >
              <AdminIcon name="menu" /> Lista
            </button>
          </div>
        </div>
        {!loading && !error && (
          <div className={ui.summary}>
            <p>
              <strong>{filtered.length}</strong> mídias{" "}
              {query.trim() || filter !== "all" || type !== "all"
                ? "com os filtros selecionados"
                : "no cadastro"}
            </p>
            {(query.trim() || filter !== "all" || type !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                  setFilter("all");
                  setType("all");
                }}
              >
                Limpar filtros
              </button>
            )}
          </div>
        )}
        {loading ? (
          <MediaLoading />
        ) : error ? (
          <MediaError message={error} onRetry={reload} />
        ) : !media.length ? (
          <MediaEmpty canCreate={canCreate} />
        ) : !filtered.length ? (
          <div className={styles.empty}>
            <span className={styles.emptyIcon}>
              <AdminIcon name="search" />
            </span>
            <h2>Nenhuma mídia encontrada</h2>
            <p>Tente outro nome ou ajuste os filtros.</p>
            <button
              className={styles.secondaryButton}
              onClick={() => {
                setQuery("");
                setType("all");
                setFilter("all");
                setPage(1);
              }}
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <MediaCollection
            canReadAudit={props.viewer.features.includes("read:audit_events")}
            view={view}
            onPreview={setPreview}
            onDelete={
              props.viewer.features.includes("delete:media")
                ? setDeletingMedia
                : undefined
            }
            canEdit={props.viewer.features.includes("update:media")}
            items={items}
          />
        )}
        {!loading && !error && filtered.length > 0 && (
          <div className={styles.pagination}>
            <p aria-live="polite">
              Mostrando{" "}
              <strong>
                {(currentPage - 1) * PAGE_SIZE + 1}–
                {Math.min(currentPage * PAGE_SIZE, filtered.length)}
              </strong>{" "}
              de <strong>{filtered.length}</strong> mídias
            </p>
            <nav aria-label="Paginação de mídias">
              <button
                className={styles.iconButton}
                aria-label="Página anterior"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <AdminIcon name="back" />
              </button>
              <span>
                Página {currentPage} de {pages}
              </span>
              <button
                className={styles.iconButton}
                aria-label="Próxima página"
                disabled={currentPage === pages}
                onClick={() => setPage(currentPage + 1)}
              >
                <AdminIcon name="arrow" />
              </button>
            </nav>
          </div>
        )}
      </section>
    </AdminLayout>
  );
}
