/* eslint-disable @next/next/no-img-element -- Signed URLs must not go through the image optimizer. */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import { getMediaDownloadUrl, mediaTypeLabels } from "lib/admin/media";
import { isItemMedia, type ItemMediaRecord } from "lib/admin/item-media";
import type { MediaRecord } from "lib/admin/types";
import useMedia from "hooks/use-media";
import AdminDialog from "./admin-dialog";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export function MediaVisual({
  media,
  alt,
  thumbnail = false,
  onExpand,
}: {
  media: MediaRecord;
  alt: string;
  thumbnail?: boolean;
  onExpand?: () => void;
}) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { replace } = useRouter();

  useEffect(() => {
    if (thumbnail && media.media_type !== "image") return;
    const controller = new AbortController();
    void getMediaDownloadUrl(
      media.id,
      AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    )
      .then((value) => {
        if (!controller.signal.aborted) setUrl(value);
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        if (failure instanceof AdminRequestError && failure.status === 401)
          void replace("/auth/login");
        setError(true);
      });
    return () => controller.abort();
  }, [media.id, media.media_type, thumbnail, attempt, replace]);

  if (thumbnail && media.media_type !== "image")
    return <span>{mediaTypeLabels[media.media_type]}</span>;
  if (error)
    return thumbnail ? (
      <span>Sem prévia</span>
    ) : (
      <div className={styles.galleryPlaceholder}>
        <p role="alert">A prévia não está disponível ou expirou.</p>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => {
            setError(false);
            setUrl("");
            setAttempt((value) => value + 1);
          }}
        >
          Atualizar prévia
        </button>
      </div>
    );
  if (!url)
    return (
      <span role={thumbnail ? undefined : "status"}>
        {thumbnail ? "…" : "Carregando prévia…"}
      </span>
    );
  if (media.media_type === "image") {
    const image = (
      <img
        src={url}
        alt={thumbnail ? "" : alt}
        referrerPolicy="no-referrer"
        onError={() => setError(true)}
      />
    );
    return onExpand ? (
      <button
        type="button"
        className={styles.galleryExpand}
        onClick={onExpand}
        aria-label="Ampliar imagem"
      >
        {image}
        <span className={styles.galleryExpandHint}>Ampliar imagem</span>
      </button>
    ) : (
      image
    );
  }
  if (media.media_type === "video")
    return (
      <video
        src={url}
        controls
        preload="metadata"
        aria-label={alt}
        onError={() => setError(true)}
      />
    );
  return (
    <audio
      src={url}
      controls
      preload="metadata"
      aria-label={alt}
      onError={() => setError(true)}
    />
  );
}

export default function ItemMediaGallery({
  itemId,
  features,
  onAddMedia,
}: {
  itemId: string;
  features: string[];
  onAddMedia?: () => void;
}) {
  const allowed =
    features.includes("read:item_media") && features.includes("read:media");
  const media = useMedia(allowed);
  const { replace } = useRouter();
  const [links, setLinks] = useState<ItemMediaRecord[]>([]);
  const [loading, setLoading] = useState(allowed);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!allowed) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    async function load() {
      await verifyAdminSession(signal, "read:item_media");
      const response = await fetch(
        `/api/v1/item_media?item_id=${encodeURIComponent(itemId)}`,
        { signal, credentials: "same-origin", cache: "no-store" },
      );
      if (response.status === 401)
        throw new AdminRequestError("Sua sessão expirou.", 401);
      if (!response.ok) throw new Error();
      const data: unknown = await response.json();
      if (
        !Array.isArray(data) ||
        !data.every((row) => isItemMedia(row) && row.item_id === itemId)
      )
        throw new Error();
      if (!controller.signal.aborted) setLinks(data);
    }
    void load()
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        if (failure instanceof AdminRequestError && failure.status === 401)
          void replace("/auth/login");
        setError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [allowed, itemId, attempt, replace]);

  const entries = links
    .flatMap((link) => {
      const asset = media.media.find((row) => row.id === link.media_asset_id);
      return asset ? [{ link, asset }] : [];
    })
    .sort(
      (a, b) =>
        Number(b.link.is_cover) - Number(a.link.is_cover) ||
        a.link.position - b.link.position ||
        a.link.id.localeCompare(b.link.id),
    );
  const current =
    entries.find((entry) => entry.link.id === selected) ?? entries[0];
  const index = current ? entries.indexOf(current) : 0;
  function move(delta: number) {
    setSelected(
      entries[(index + delta + entries.length) % entries.length].link.id,
    );
  }

  if (!allowed)
    return (
      <p className={styles.galleryPlaceholder}>
        Você não tem permissão para visualizar os arquivos deste item.
      </p>
    );
  if (loading || media.loading)
    return (
      <p role="status" className={styles.galleryPlaceholder}>
        Carregando mídias do item…
      </p>
    );
  if (error || media.error)
    return (
      <div className={styles.galleryPlaceholder}>
        <p role="alert">Não foi possível carregar a galeria.</p>
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => {
            setError(false);
            setLoading(true);
            setAttempt((value) => value + 1);
            media.reload();
          }}
        >
          Tentar novamente
        </button>
      </div>
    );
  if (!current)
    return (
      <div className={styles.galleryPlaceholder}>
        <AdminIcon name="media" />
        <p>
          {links.length
            ? "As mídias vinculadas estão indisponíveis para consulta."
            : "Este item ainda não possui mídias."}
        </p>
        {features.includes("create:item_media") &&
          (onAddMedia ? (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={onAddMedia}
            >
              Adicionar mídia
            </button>
          ) : (
            <Link
              href={`/admin/pecas/${itemId}#midias`}
              className={styles.secondaryButton}
            >
              Adicionar mídia
            </Link>
          ))}
      </div>
    );
  const description =
    current.link.alt_text ||
    current.link.caption ||
    current.asset.original_filename;
  return (
    <section className={styles.itemGallery} aria-label="Galeria do item">
      <div className={styles.galleryStage}>
        <MediaVisual
          key={current.asset.id}
          media={current.asset}
          alt={description}
          onExpand={
            current.asset.media_type === "image"
              ? () => setExpanded(true)
              : undefined
          }
        />
      </div>
      <div className={styles.galleryCaption} aria-live="polite">
        <p>{current.link.caption || current.asset.original_filename}</p>
        <span>
          {index + 1} de {entries.length}
          {current.link.is_cover ? " · Capa" : ""}
        </span>
      </div>
      {entries.length > 1 && (
        <div
          className={styles.galleryThumbnails}
          role="group"
          aria-label="Selecionar mídia"
        >
          {entries.map(({ link, asset }, position) => (
            <button
              key={link.id}
              type="button"
              aria-pressed={current.link.id === link.id}
              aria-label={`${position + 1}: ${link.caption || asset.original_filename}`}
              onClick={() => setSelected(link.id)}
            >
              <MediaVisual media={asset} alt="" thumbnail />
            </button>
          ))}
        </div>
      )}
      {expanded && (
        <AdminDialog
          titleId="item-gallery-title"
          initialFocus={closeRef}
          busy={false}
          onClose={() => setExpanded(false)}
          className={styles.galleryLightbox}
        >
          <div
            onKeyDown={(event) => {
              if (
                entries.length < 2 ||
                (event.target as HTMLElement).closest("video, audio")
              )
                return;
              if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                move(event.key === "ArrowLeft" ? -1 : 1);
              }
            }}
          >
            <header className={styles.itemDrawerHeader}>
              <h2 id="item-gallery-title">
                {current.link.caption || current.asset.original_filename}
              </h2>
              <button
                ref={closeRef}
                type="button"
                className={styles.iconButton}
                aria-label="Fechar imagem ampliada"
                onClick={() => setExpanded(false)}
              >
                <AdminIcon name="close" />
              </button>
            </header>
            <div className={styles.galleryStage}>
              <MediaVisual
                key={current.asset.id}
                media={current.asset}
                alt={description}
              />
            </div>
            <div className={styles.itemDrawerBody}>
              {current.link.alt_text && <p>{current.link.alt_text}</p>}
              {current.asset.credit_line && (
                <p>Crédito: {current.asset.credit_line}</p>
              )}
              {entries.length > 1 && (
                <nav
                  className={styles.galleryNavigation}
                  aria-label="Navegar pelas mídias"
                >
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={() => move(-1)}
                  >
                    Anterior
                  </button>
                  <span aria-live="polite">
                    {index + 1} de {entries.length}
                  </span>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={() => move(1)}
                  >
                    Próxima
                  </button>
                </nav>
              )}
            </div>
          </div>
        </AdminDialog>
      )}
    </section>
  );
}
