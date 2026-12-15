/* eslint-disable @next/next/no-img-element -- Public media is authorized at request time. */
import { useCallback, useRef, useState } from "react";
import AdminDialog from "components/admin/admin-dialog";
import AdminIcon from "components/admin/icons";
import type { PublicItemMedia } from "lib/public-item";
import adminStyles from "styles/admin.module.css";
import styles from "styles/public-item.module.css";

const labels = { image: "Imagem", video: "Vídeo", audio: "Áudio" };

function MediaVisual({
  entry,
  onExpand,
}: {
  entry: PublicItemMedia;
  onExpand?: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const checkImage = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth === 0) setFailed(true);
  }, []);
  const checkMedia = useCallback((element: HTMLMediaElement | null) => {
    if (element?.error) setFailed(true);
  }, []);
  const src = attempt ? `${entry.src}?tentativa=${attempt}` : entry.src;
  if (failed)
    return (
      <div className={styles.mediaEmpty}>
        <AdminIcon name="media" />
        <p role="alert">Esta mídia não está disponível no momento.</p>
        <span>O acesso pode ter mudado ou o arquivo não carregou.</span>
        <button
          type="button"
          className={adminStyles.secondaryButton}
          onClick={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}
        >
          Tentar novamente
        </button>
      </div>
    );
  if (entry.type === "image") {
    const picture = (
      <img
        ref={checkImage}
        src={src}
        alt={entry.alt}
        onError={() => setFailed(true)}
        referrerPolicy="no-referrer"
      />
    );
    return onExpand ? (
      <button
        type="button"
        className={styles.expandImage}
        onClick={onExpand}
        aria-label="Ampliar imagem"
      >
        {picture}
        <span className={styles.expandHint}>
          <AdminIcon name="search" /> Ampliar imagem
        </span>
      </button>
    ) : (
      picture
    );
  }
  if (entry.type === "video")
    return (
      <video
        ref={checkMedia}
        key={src}
        src={src}
        controls
        playsInline
        preload="metadata"
        aria-label={entry.alt}
        onError={() => setFailed(true)}
      />
    );
  return (
    <div className={styles.audioStage}>
      <AdminIcon name="audio" />
      <p>Escute este registro do acervo</p>
      <audio
        ref={checkMedia}
        key={src}
        src={src}
        controls
        preload="metadata"
        aria-label={entry.alt}
        onError={() => setFailed(true)}
      />
    </div>
  );
}

export default function PublicItemGallery({
  entries,
}: {
  entries: PublicItemMedia[];
}) {
  const [selected, setSelected] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const current = entries[selected] ?? entries[0];
  function move(delta: number) {
    setSelected((index) => (index + delta + entries.length) % entries.length);
  }
  const controls = entries.length > 1 && (
    <div className={styles.galleryControls}>
      <button
        type="button"
        className={adminStyles.iconButton}
        onClick={() => move(-1)}
        aria-label="Mídia anterior"
      >
        ←
      </button>
      <span role="status">
        {selected + 1} de {entries.length}
      </span>
      <button
        type="button"
        className={adminStyles.iconButton}
        onClick={() => move(1)}
        aria-label="Próxima mídia"
      >
        →
      </button>
    </div>
  );

  if (!current)
    return (
      <div className={styles.mediaEmpty}>
        <AdminIcon name="museum" />
        <p>Um acervo de histórias</p>
        <span>
          Não há mídias disponíveis para esta consulta. Explore as informações
          sobre o item ao lado.
        </span>
      </div>
    );

  return (
    <section className={styles.gallery} aria-label="Mídias do item">
      <figure className={styles.figure}>
        <div className={styles.mediaStage}>
          <MediaVisual
            key={current.id}
            entry={current}
            onExpand={
              current.type === "image" ? () => setExpanded(true) : undefined
            }
          />
        </div>
        <figcaption className={styles.caption}>
          <div>
            <span className={styles.eyebrow}>
              {labels[current.type]} DO ACERVO
            </span>
            {current.caption && <p>{current.caption}</p>}
          </div>
          {controls}
        </figcaption>
      </figure>
      {entries.length > 1 && (
        <div
          className={styles.thumbnails}
          role="group"
          aria-label="Escolher mídia"
        >
          {entries.map((entry, index) => (
            <button
              type="button"
              key={entry.id}
              aria-label={`Ver ${labels[entry.type].toLowerCase()} ${index + 1}`}
              aria-pressed={selected === index}
              onClick={() => setSelected(index)}
            >
              {entry.type === "image" ? (
                <img
                  src={entry.src}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <AdminIcon name={entry.type} />
              )}
              <span>{index + 1}</span>
            </button>
          ))}
        </div>
      )}
      {(current.credit || current.rights || current.licenseUrl) && (
        <div className={styles.credits}>
          {current.credit && <p>Crédito: {current.credit}</p>}
          {current.rights && <p>{current.rights}</p>}
          {current.licenseUrl && (
            <a
              href={current.licenseUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              Consultar licença ↗
            </a>
          )}
        </div>
      )}
      {expanded && (
        <AdminDialog
          titleId="public-gallery-title"
          initialFocus={closeButton}
          busy={false}
          onClose={() => setExpanded(false)}
          className={styles.lightbox}
        >
          <div className={styles.lightboxHeader}>
            <h2 id="public-gallery-title">
              {current.caption || "Mídia do acervo"}
            </h2>
            <button
              type="button"
              ref={closeButton}
              className={adminStyles.iconButton}
              aria-label="Fechar ampliação"
              onClick={() => setExpanded(false)}
            >
              <AdminIcon name="close" />
            </button>
          </div>
          <div className={styles.lightboxStage}>
            <MediaVisual key={current.id} entry={current} />
          </div>
          {controls}
        </AdminDialog>
      )}
    </section>
  );
}
