import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import type { CollectionItemRecord, MediaRecord } from "lib/admin/types";
import { type ItemMediaRecord, isItemMedia } from "lib/admin/item-media";
import useMedia from "hooks/use-media";
import { MediaVisual } from "./item-media-gallery";
import ItemMediaOrder from "./item-media-order";
import ItemMediaUpload from "./item-media-upload";
import ItemMediaFields from "./item-media-fields";
import MediaPreviewDialog from "./media-preview-dialog";
import AuditHistoryLink from "./audit-history-link";
import styles from "styles/admin.module.css";

export default function ItemMediaPanel({
  item,
  features,
  busy: parentBusy,
  onBusyChange,
  onChanged,
}: {
  item: CollectionItemRecord;
  features: string[];
  busy: boolean;
  onBusyChange: (busy: boolean) => void;
  onChanged?: () => void;
}) {
  const router = useRouter();
  const itemId = item.id;
  const canRead = features.includes("read:item_media");
  const canCreate = features.includes("create:item_media");
  const canUpdate = features.includes("update:item_media");
  const canDelete = features.includes("delete:item_media");
  const canReadMedia = features.includes("read:media");
  const [uploading, setUploading] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [records, setRecords] = useState<ItemMediaRecord[]>([]);
  const [loading, setLoading] = useState(canRead);
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState<ItemMediaRecord | "new" | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const pendingFocus = useRef(false);
  const listRef = useRef<HTMLUListElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const lock = useRef(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const media = useMedia(canReadMedia && (canRead || editing !== null));
  const [preview, setPreview] = useState<MediaRecord | null>(null);
  const mediaName = (id: string) =>
    media.media.find((asset) => asset.id === id)?.original_filename ??
    "Mídia vinculada (consulta indisponível)";
  const current = editing && editing !== "new" ? editing : null;

  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();

    async function load() {
      try {
        await verifyAdminSession(
          AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
          "read:item_media",
        );
        const response = await fetch(
          `/api/v1/item_media?item_id=${encodeURIComponent(itemId)}`,
          {
            signal: AbortSignal.any([
              controller.signal,
              AbortSignal.timeout(15000),
            ]),
            credentials: "same-origin",
            cache: "no-store",
          },
        );
        if (response.status === 401)
          throw new AdminRequestError("Sua sessão expirou.", 401);
        if (!response.ok) throw new Error();
        const data: unknown = await response.json();
        if (
          !Array.isArray(data) ||
          !data.every((entry) => isItemMedia(entry) && entry.item_id === itemId)
        )
          throw new Error();
        if (!controller.signal.aborted) setRecords(data);
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure instanceof AdminRequestError && failure.status === 401) {
          await router.replace("/auth/login");
          return;
        }
        setLoadError(
          "Não foi possível carregar as mídias do item. Tente novamente.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [canRead, itemId, version, router]);

  useEffect(() => {
    if (!pendingFocus.current || loading) return;
    pendingFocus.current = false;
    const row = highlightedId
      ? listRef.current?.querySelector<HTMLElement>(
          `[data-item-media-id="${highlightedId}"]`,
        )
      : null;
    (row ?? headingRef.current)?.focus();
  }, [loading, records, highlightedId]);

  function cancelEditing() {
    setOrdering(false);
    setEditing(null);
    setDeleting(null);
    setError("");
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function refresh() {
    setOrdering(false);
    setEditing(null);
    setDeleting(null);
    setError("");
    setUncertain(false);
    setLoadError("");
    setLoading(canRead);
    setVersion((value) => value + 1);
    onChanged?.();
  }

  async function mutate(
    method: "POST" | "PATCH" | "DELETE",
    id?: string,
    input?: Record<string, unknown>,
  ) {
    if (lock.current || uncertain || parentBusy) return;
    if (method === "DELETE" && !deleteReason.trim()) {
      setError("Informe a justificativa da remoção.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    lock.current = true;
    setBusy(true);
    onBusyChange(true);

    setError("");
    setNotice("");
    let sent = false;

    try {
      const feature =
        method === "POST"
          ? "create:item_media"
          : method === "PATCH"
            ? "update:item_media"
            : "delete:item_media";
      await verifyAdminSession(AbortSignal.timeout(15000), feature);
      sent = true;
      const response = await fetch(
        `/api/v1/item_media${id ? "/" + encodeURIComponent(id) : ""}`,
        {
          method,
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body:
            method === "DELETE"
              ? JSON.stringify({ reason: deleteReason.trim() })
              : input
                ? JSON.stringify(input)
                : undefined,
          signal: AbortSignal.timeout(20000),
        },
      );
      if (response.status === 401)
        throw new AdminRequestError("Sua sessão expirou.", 401);
      if (response.status >= 500) throw new Error();
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new AdminRequestError(
          body?.message || "Não foi possível concluir a operação.",
          response.status,
        );
      }
      const saved = method === "DELETE" ? null : await response.json();
      if (
        id === "order" &&
        (!Array.isArray(saved) ||
          saved.length !== records.length ||
          !saved.every((row) => isItemMedia(row) && row.item_id === itemId))
      )
        throw new Error();
      setHighlightedId(saved?.id ?? null);
      pendingFocus.current = true;
      refresh();
      if (canReadMedia) media.reload();
      setNotice(
        method === "DELETE"
          ? "Vínculo removido. O arquivo original foi preservado."
          : id === "order"
            ? "Ordem das mídias salva."
            : method === "PATCH" && input?.is_cover === true
              ? "Capa atualizada."
              : "Mídia do item salva.",
      );
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar a operação. Atualize a lista antes de tentar novamente.",
        );
      } else {
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível verificar seu acesso. Tente novamente.",
        );
      }
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  if (!canRead && !features.includes("create:item_media")) return null;

  return (
    <section
      className={styles.identifierPanel}
      aria-label="Mídias do item"
      aria-busy={busy}
    >
      <div className={styles.panelHeading}>
        <div>
          <h2 ref={headingRef} tabIndex={-1}>
            Mídias do item
          </h2>
          <p>
            Organize fotografias, áudios e vídeos. Vincular um arquivo não o
            torna público automaticamente.
          </p>
        </div>
        <div className={styles.itemMediaRowActions}>
          {canCreate &&
            features.includes("create:media") &&
            canRead &&
            !editing &&
            !ordering &&
            !deleting && (
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={
                  parentBusy || busy || uncertain || loading || !!loadError
                }
                onClick={() => setUploading(true)}
              >
                Enviar arquivos
              </button>
            )}
          {canRead &&
            canUpdate &&
            records.length > 1 &&
            !loading &&
            !loadError &&
            !ordering &&
            !editing &&
            !deleting && (
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={busy || parentBusy || uncertain}
                onClick={() => {
                  setOrdering(true);
                  setError("");
                  setNotice("");
                }}
              >
                Organizar mídias
              </button>
            )}
          {canCreate && !editing && !ordering && (
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={parentBusy || busy || uncertain}
              onClick={() => {
                setEditing("new");
                setDeleting(null);
                setError("");
              }}
            >
              Adicionar mídia
            </button>
          )}
        </div>
      </div>
      {uploading && (
        <ItemMediaUpload
          itemId={itemId}
          startPosition={
            records.length
              ? Math.max(...records.map((row) => row.position)) + 1
              : 0
          }
          onBusyChange={(value) => {
            setBusy(value);
            onBusyChange(value);
          }}
          onClose={() => {
            setUploading(false);
            refresh();
            if (canReadMedia) media.reload();
          }}
        />
      )}
      {notice && (
        <p role="status" className={styles.successNotice}>
          {notice}
        </p>
      )}
      {error && (
        <p
          ref={errorRef}
          tabIndex={-1}
          role="alert"
          className={styles.errorNotice}
        >
          {error}
        </p>
      )}
      {uncertain && (
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={refresh}
        >
          Atualizar lista
        </button>
      )}
      {ordering && error && !uncertain && (
        <button
          type="button"
          className={styles.secondaryButton}
          disabled={busy || parentBusy}
          onClick={refresh}
        >
          Atualizar lista
        </button>
      )}
      {ordering && (
        <ItemMediaOrder
          records={records}
          assets={media.media}
          mediaName={mediaName}
          busy={busy || parentBusy}
          uncertain={uncertain}
          onCancel={cancelEditing}
          onSave={(ids) =>
            void mutate("PATCH", "order", { item_id: itemId, ids })
          }
        />
      )}
      {editing && (
        <ItemMediaFields
          key={current?.id ?? "new"}
          current={current}
          item={item}
          records={records}
          features={features}
          assets={media.media}
          ready={canReadMedia && !media.loading && !media.error}
          busy={busy || parentBusy}
          uncertain={uncertain}
          onCancel={cancelEditing}
          onSave={(input) =>
            void mutate(
              current ? "PATCH" : "POST",
              current?.id,
              current ? input : { ...input, item_id: itemId },
            )
          }
        />
      )}
      {preview && (
        <MediaPreviewDialog
          item={preview}
          canReadAudit={features.includes("read:audit_events")}
          onClose={() => setPreview(null)}
        />
      )}
      {media.error && (
        <div role="alert">
          <p>{media.error}</p>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={busy || parentBusy}
            onClick={media.reload}
          >
            Recarregar arquivos
          </button>
        </div>
      )}
      {ordering ? null : !canRead ? (
        <p>Você não tem permissão para consultar as mídias do item.</p>
      ) : loading ? (
        <p role="status">Carregando mídias do item…</p>
      ) : loadError ? (
        <div role="alert">
          <p>{loadError}</p>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={refresh}
          >
            Tentar novamente
          </button>
        </div>
      ) : records.length === 0 ? (
        <p>
          Nenhuma mídia vinculada.
          {canCreate && " Adicione fotografias, áudios ou vídeos ao item."}
        </p>
      ) : (
        <ul
          ref={listRef}
          className={`${styles.identifierList} ${styles.itemMediaList}`}
        >
          {records.map((record) => {
            const asset = media.media.find(
              (row) => row.id === record.media_asset_id,
            );
            return (
              <li
                key={record.id}
                data-item-media-id={record.id}
                tabIndex={-1}
                className={
                  record.id === highlightedId
                    ? styles.identifierHighlighted
                    : undefined
                }
              >
                {asset && canReadMedia ? (
                  <button
                    type="button"
                    className={styles.itemMediaThumbnail}
                    disabled={parentBusy || busy}
                    aria-label={`Pré-visualizar ${asset.original_filename}`}
                    onClick={() => setPreview(asset)}
                  >
                    <MediaVisual media={asset} alt="" thumbnail />
                  </button>
                ) : (
                  <div className={styles.itemMediaThumbnail}>
                    <span>Sem prévia</span>
                  </div>
                )}
                <div className={styles.identifierContent}>
                  <strong>{mediaName(record.media_asset_id)}</strong>
                  <p>
                    Posição {record.position}
                    {record.is_cover ? " · Capa" : ""} ·{" "}
                    {record.is_public
                      ? item.is_active &&
                        item.publication_status === "published" &&
                        media.media.find(
                          (asset) => asset.id === record.media_asset_id,
                        )?.publication_allowed
                        ? "Pública"
                        : "Marcada como pública · confira a disponibilidade do item e a autorização da mídia"
                      : "Uso interno"}
                  </p>
                  {record.caption && (
                    <p className={styles.identifierNotes}>{record.caption}</p>
                  )}
                  {record.alt_text && (
                    <p className={styles.identifierNotes}>
                      Descrição acessível: {record.alt_text}
                    </p>
                  )}
                </div>
                {deleting === record.id ? (
                  <div className={styles.itemMediaRemove}>
                    <p>
                      Remover “{mediaName(record.media_asset_id)}” deste item? O
                      arquivo continuará disponível no cadastro de mídias. O
                      histórico será preservado.
                    </p>
                    <div className={styles.field}>
                      <label htmlFor="item-media-delete-reason">
                        Justificativa da remoção *
                      </label>
                      <textarea
                        id="item-media-delete-reason"
                        value={deleteReason}
                        onChange={(event) =>
                          setDeleteReason(event.target.value)
                        }
                        disabled={parentBusy || busy}
                        rows={3}
                        required
                      />
                    </div>
                    <div className={styles.identifierActions}>
                      <button
                        type="button"
                        className={styles.secondaryButton}
                        disabled={parentBusy || busy}
                        onClick={cancelEditing}
                      >
                        Cancelar remoção
                      </button>
                      <button
                        type="button"
                        className={styles.dangerButton}
                        disabled={parentBusy || busy || uncertain}
                        onClick={() => void mutate("DELETE", record.id)}
                      >
                        {busy ? "Removendo…" : "Confirmar remoção"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className={styles.itemMediaRowActions}>
                    {canReadMedia &&
                      media.media.some(
                        (asset) => asset.id === record.media_asset_id,
                      ) && (
                        <button
                          type="button"
                          className={styles.secondaryButton}
                          disabled={parentBusy || busy}
                          onClick={() =>
                            setPreview(
                              media.media.find(
                                (asset) => asset.id === record.media_asset_id,
                              )!,
                            )
                          }
                        >
                          Visualizar mídia
                        </button>
                      )}
                    {canUpdate &&
                      !record.is_cover &&
                      media.media.some(
                        (asset) =>
                          asset.id === record.media_asset_id &&
                          asset.media_type === "image",
                      ) && (
                        <button
                          type="button"
                          className={styles.secondaryButton}
                          disabled={
                            parentBusy ||
                            busy ||
                            uncertain ||
                            editing !== null ||
                            deleting !== null
                          }
                          aria-label={`Usar como capa: ${mediaName(record.media_asset_id)}`}
                          onClick={() =>
                            void mutate("PATCH", record.id, { is_cover: true })
                          }
                        >
                          Usar como capa
                        </button>
                      )}
                    {canUpdate && (
                      <button
                        type="button"
                        className={styles.secondaryButton}
                        disabled={
                          parentBusy || busy || uncertain || editing !== null
                        }
                        aria-label={`Editar vínculo ${mediaName(record.media_asset_id)}`}
                        onClick={() => {
                          setEditing(record);
                          setDeleting(null);
                          setError("");
                        }}
                      >
                        Editar
                      </button>
                    )}
                    <AuditHistoryLink
                      entity="item_media"
                      id={record.id}
                      allowed={features.includes("read:audit_events")}
                    />
                    {canDelete && (
                      <button
                        type="button"
                        className={styles.secondaryButton}
                        disabled={
                          parentBusy || busy || uncertain || editing !== null
                        }
                        aria-label={`Remover vínculo ${mediaName(record.media_asset_id)}`}
                        onClick={() => {
                          setDeleteReason("");
                          setDeleting(record.id);
                          setError("");
                        }}
                      >
                        Remover vínculo
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
