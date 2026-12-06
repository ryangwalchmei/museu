import AuditHistoryLink from "./audit-history-link";
/* eslint-disable @next/next/no-img-element -- Signed URLs are temporary and must not go through the image optimizer. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatCollectionDate } from "lib/admin/client";
import {
  formatMediaSize,
  getMediaDownloadUrl,
  mediaTypeIcons,
  mediaTypeLabels,
} from "lib/admin/media";
import type { MediaRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export function MediaStats({
  items,
  loading,
  failed,
}: {
  items: MediaRecord[];
  loading: boolean;
  failed: boolean;
}) {
  const published = items.filter((item) => item.publication_allowed).length;
  const stats = [
    {
      label: "Total de mídias",
      value: items.length,
      detail: "Imagens, áudios e vídeos",
      icon: "media" as const,
    },
    {
      label: "Publicação permitida",
      value: published,
      detail: "Autorizadas para acesso público",
      icon: "check" as const,
    },
    {
      label: "Mídias privadas",
      value: items.length - published,
      detail: "Acesso restrito à equipe",
      icon: "pause" as const,
    },
  ];
  return (
    <div className={styles.stats}>
      {stats.map((stat) => (
        <div key={stat.label} className={styles.statCard}>
          <div>
            <span>{stat.label}</span>
            <AdminIcon name={stat.icon} />
          </div>
          <strong>
            {loading || failed ? "—" : stat.value.toLocaleString("pt-BR")}
          </strong>
          <small>{stat.detail}</small>
        </div>
      ))}
    </div>
  );
}

export function MediaStatus({ published }: { published: boolean }) {
  return (
    <span
      className={`${styles.statusBadge} ${published ? styles.activeStatus : styles.inactiveStatus}`}
    >
      <span />
      {published ? "Publicação permitida" : "Privada"}
    </span>
  );
}

function MediaThumbnail({ item }: { item: MediaRecord }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (item.media_type !== "image") return;
    const controller = new AbortController();
    void getMediaDownloadUrl(
      item.id,
      AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    )
      .then((value) => {
        if (!controller.signal.aborted) setUrl(value);
      })
      .catch(() => {
        /* The preview dialog provides a retry and a full error message. */
      });
    return () => controller.abort();
  }, [item.id, item.media_type]);
  return url && !failed ? (
    <img
      src={url}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  ) : (
    <AdminIcon name={mediaTypeIcons[item.media_type]} />
  );
}

export function MediaCollection({
  view,
  items,
  canEdit,
  canReadAudit = false,
  onDelete,
  onPreview,
}: {
  view: "grid" | "list";
  items: MediaRecord[];
  canEdit: boolean;
  canReadAudit?: boolean;
  onDelete?: (item: MediaRecord) => void;
  onPreview: (item: MediaRecord) => void;
}) {
  return (
    <div className={view === "list" ? styles.mediaList : styles.mediaGrid}>
      {items.map((item) => (
        <article key={item.id} className={styles.mediaCard}>
          <button
            type="button"
            className={styles.mediaCover}
            onClick={() => onPreview(item)}
            aria-label={`Visualizar ${item.original_filename}`}
            aria-haspopup="dialog"
          >
            <MediaThumbnail item={item} />
            <span className={styles.mediaType}>
              {mediaTypeLabels[item.media_type]}
            </span>
            <span className={styles.mediaCoverAction}>Visualizar arquivo</span>
          </button>
          <div className={styles.mediaCardBody}>
            <MediaStatus published={item.publication_allowed} />
            <h3 title={item.original_filename}>{item.original_filename}</h3>
            <p className={styles.mediaCredit}>
              {item.credit_line || "Crédito não informado"}
            </p>
            <p className={styles.mediaDetails}>
              <span>
                {formatMediaSize(item.size_bytes)}
                {item.width_px && item.height_px
                  ? ` · ${item.width_px} × ${item.height_px} px`
                  : ""}
              </span>
              <time dateTime={item.created_at}>
                {formatCollectionDate(item.created_at)}
              </time>
            </p>
            <div className={styles.mediaActions}>
              <button
                type="button"
                className={styles.editLink}
                onClick={() => onPreview(item)}
                aria-label={`Abrir e baixar ${item.original_filename}`}
              >
                <AdminIcon name="download" />
                Abrir / baixar
              </button>
              <AuditHistoryLink
                entity="media"
                id={item.id}
                allowed={canReadAudit}
              />
              {canEdit && (
                <Link
                  href={`/admin/midias/${item.id}/editar`}
                  className={styles.editLink}
                  aria-label={`Editar ${item.original_filename}`}
                >
                  <AdminIcon name="edit" />
                  Editar
                </Link>
              )}
              {onDelete && (
                <button
                  type="button"
                  className={styles.deleteLink}
                  aria-label={`Excluir ${item.original_filename}`}
                  aria-haspopup="dialog"
                  onClick={() => onDelete(item)}
                >
                  <AdminIcon name="trash" />
                  Excluir
                </button>
              )}
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

export function MediaLoading() {
  return (
    <div className={styles.loading} role="status">
      <span className={styles.spinner} />
      Carregando mídias…
    </div>
  );
}
export function MediaError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="info" />
      </span>
      <h2>Não foi possível carregar</h2>
      <p role="alert">{message}</p>
      <button className={styles.secondaryButton} onClick={onRetry}>
        <AdminIcon name="refresh" />
        Tentar novamente
      </button>
    </div>
  );
}
export function MediaEmpty({ canCreate }: { canCreate: boolean }) {
  return (
    <div className={styles.empty}>
      <span className={styles.emptyIcon}>
        <AdminIcon name="media" />
      </span>
      <h2>As histórias também vivem nos arquivos.</h2>
      <p>
        Reúna fotografias, gravações e vídeos que documentam a memória do
        acervo.
      </p>
      {canCreate && (
        <Link href="/admin/midias/nova" className={styles.primaryButton}>
          <AdminIcon name="upload" />
          Enviar primeira mídia
        </Link>
      )}
    </div>
  );
}
