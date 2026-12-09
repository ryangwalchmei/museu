import { useEffect, useRef, useState } from "react";
import type { ItemMediaRecord } from "lib/admin/item-media";
import type { MediaRecord } from "lib/admin/types";
import { MediaVisual } from "./item-media-gallery";
import styles from "styles/admin.module.css";

export default function ItemMediaOrder({
  records,
  assets,
  mediaName,
  busy,
  uncertain,
  onSave,
  onCancel,
}: {
  records: ItemMediaRecord[];
  assets: MediaRecord[];
  mediaName: (id: string) => string;
  busy: boolean;
  uncertain: boolean;
  onSave: (ids: string[]) => void;
  onCancel: () => void;
}) {
  const [ordered, setOrdered] = useState(records);
  const [announcement, setAnnouncement] = useState("");
  const [dragging, setDragging] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  const listRef = useRef<HTMLOListElement>(null);
  const disabled = busy || uncertain;
  const changed = ordered.some((row, index) => row.id !== records[index]?.id);

  function move(id: string, destination: number) {
    if (disabled) return;
    const source = ordered.findIndex((row) => row.id === id);
    if (
      source < 0 ||
      destination < 0 ||
      destination >= ordered.length ||
      source === destination
    )
      return;
    const next = [...ordered];
    const [row] = next.splice(source, 1);
    next.splice(destination, 0, row);
    setOrdered(next);
    setAnnouncement(
      `${mediaName(row.media_asset_id)} movida para a posição ${destination + 1} de ${next.length}.`,
    );
    requestAnimationFrame(() =>
      listRef.current
        ?.querySelector<HTMLElement>(`[data-order-id="${id}"]`)
        ?.focus(),
    );
  }

  return (
    <section className={styles.identifierForm} aria-label="Organizar mídias">
      <h3 ref={headingRef} tabIndex={-1}>
        Organizar mídias
      </h3>
      <p>
        Arraste os arquivos ou use os botões para mover. Salve quando terminar.
        A capa continua em destaque na galeria.
      </p>
      <p role="status" className={styles.mediaOrderStatus}>
        {announcement || "A ordem só será alterada depois de salvar."}
      </p>
      <ol ref={listRef} className={styles.mediaOrderList}>
        {ordered.map((row, index) => (
          <li
            key={row.id}
            data-order-id={row.id}
            tabIndex={-1}
            draggable={!disabled}
            className={target === row.id ? styles.mediaOrderTarget : undefined}
            onDragStart={(event) => {
              if (disabled) {
                event.preventDefault();
                return;
              }
              setDragging(row.id);
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", row.id);
            }}
            onDragOver={(event) => {
              if (disabled || !dragging) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              setTarget(row.id);
            }}
            onDrop={(event) => {
              event.preventDefault();
              if (!disabled && dragging) move(dragging, index);
              setDragging(null);
              setTarget(null);
            }}
            onDragEnd={() => {
              setDragging(null);
              setTarget(null);
            }}
          >
            <span className={styles.mediaOrderGrip} aria-hidden="true">
              ⠿
            </span>
            <span className={styles.mediaOrderThumbnail}>
              {assets
                .filter((asset) => asset.id === row.media_asset_id)
                .map((asset) => (
                  <MediaVisual key={asset.id} media={asset} alt="" thumbnail />
                ))}
            </span>
            <div className={styles.mediaOrderName}>
              <strong>{mediaName(row.media_asset_id)}</strong>
              <p>
                Posição {index + 1}
                {row.is_cover ? " · Capa" : ""}
              </p>
              {row.caption && <p>{row.caption}</p>}
            </div>
            <div className={styles.identifierActions}>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={disabled || index === 0}
                aria-label={`Mover ${mediaName(row.media_asset_id)} para cima`}
                onClick={() => move(row.id, index - 1)}
              >
                ↑ Subir
              </button>
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={disabled || index === ordered.length - 1}
                aria-label={`Mover ${mediaName(row.media_asset_id)} para baixo`}
                onClick={() => move(row.id, index + 1)}
              >
                ↓ Descer
              </button>
            </div>
          </li>
        ))}
      </ol>
      <div className={styles.identifierActions}>
        <button
          type="button"
          className={styles.secondaryButton}
          disabled={busy}
          onClick={onCancel}
        >
          Cancelar organização
        </button>
        <button
          type="button"
          className={styles.primaryButton}
          disabled={disabled || !changed}
          onClick={() => onSave(ordered.map((row) => row.id))}
        >
          {busy ? "Salvando…" : "Salvar ordem"}
        </button>
      </div>
    </section>
  );
}
