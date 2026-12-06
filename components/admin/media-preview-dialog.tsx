import AuditHistoryLink from "./audit-history-link";
/* eslint-disable @next/next/no-img-element -- Keep signed media URLs out of the image optimizer. */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError } from "lib/admin/client";
import {
  formatMediaSize,
  getMediaDownloadUrl,
  mediaTypeLabels,
} from "lib/admin/media";
import type { MediaRecord } from "lib/admin/types";
import AdminDialog from "./admin-dialog";
import AdminIcon from "./icons";
import { MediaStatus } from "./media-ui";
import styles from "styles/admin.module.css";

export default function MediaPreviewDialog({
  item,
  onClose,
  canReadAudit = false,
}: {
  item: MediaRecord;
  canReadAudit?: boolean;
  onClose: () => void;
}) {
  const { replace } = useRouter();
  const closeRef = useRef<HTMLButtonElement>(null);
  const downloadController = useRef<AbortController | null>(null);
  const lock = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void getMediaDownloadUrl(
      item.id,
      AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    )
      .then((value) => {
        if (!controller.signal.aborted) setUrl(value);
      })
      .catch(async (failure: unknown) => {
        if (controller.signal.aborted) return;
        if (failure instanceof AdminRequestError && failure.status === 401) {
          await replace("/auth/login");
          return;
        }
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível abrir a mídia. Tente novamente.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [item.id, attempt, replace]);
  useEffect(() => () => downloadController.current?.abort(), []);

  async function download() {
    if (lock.current) return;
    lock.current = true;
    setDownloading(true);
    setDownloadError("");
    const controller = new AbortController();
    downloadController.current = controller;
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(120000),
    ]);
    try {
      const freshUrl = await getMediaDownloadUrl(item.id, signal, true);
      if (controller.signal.aborted) return;
      const anchor = document.createElement("a");
      anchor.href = freshUrl;
      anchor.download = item.original_filename;
      anchor.rel = "noopener noreferrer";
      anchor.referrerPolicy = "no-referrer";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (failure) {
      if (controller.signal.aborted) return;
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await replace("/auth/login");
        return;
      }
      setDownloadError(
        failure instanceof AdminRequestError
          ? failure.message
          : "Não foi possível baixar diretamente. Abra o arquivo em nova aba para salvá-lo pelo navegador.",
      );
    } finally {
      lock.current = false;
      if (!controller.signal.aborted) setDownloading(false);
    }
  }
  function refresh() {
    setUrl("");
    setError("");
    setDownloadError("");
    setLoading(true);
    setAttempt((value) => value + 1);
  }
  function previewFailed() {
    setError(
      "A prévia não está disponível ou expirou. Atualize a prévia ou abra o arquivo em nova aba.",
    );
  }

  return (
    <AdminDialog
      titleId="media-preview-title"
      initialFocus={closeRef}
      busy={downloading}
      onClose={onClose}
    >
      <div className={styles.mediaPreviewHeading}>
        <div>
          <p className={styles.eyebrow}>
            {mediaTypeLabels[item.media_type]} ·{" "}
            {formatMediaSize(item.size_bytes)}
          </p>
          <h2 id="media-preview-title">{item.original_filename}</h2>
        </div>
        <button
          ref={closeRef}
          type="button"
          className={styles.iconButton}
          onClick={onClose}
          disabled={downloading}
          aria-label="Fechar prévia"
        >
          <AdminIcon name="close" />
        </button>
      </div>
      <div className={styles.mediaPreview}>
        {loading ? (
          <div className={styles.loading} role="status">
            <span className={styles.spinner} />
            Preparando prévia…
          </div>
        ) : error ? (
          <div className={styles.empty}>
            <p role="alert">{error}</p>
            <button className={styles.secondaryButton} onClick={refresh}>
              <AdminIcon name="refresh" />
              Atualizar prévia
            </button>
          </div>
        ) : url ? (
          item.media_type === "image" ? (
            <img
              src={url}
              alt={item.original_filename}
              onError={previewFailed}
              referrerPolicy="no-referrer"
            />
          ) : item.media_type === "video" ? (
            <video
              src={url}
              controls
              preload="metadata"
              onError={previewFailed}
              aria-label={item.original_filename}
            />
          ) : (
            <audio
              src={url}
              controls
              preload="metadata"
              onError={previewFailed}
              aria-label={item.original_filename}
            />
          )
        ) : null}
      </div>
      <div className={styles.mediaPreviewInfo}>
        <MediaStatus published={item.publication_allowed} />
        <p>
          <strong>Crédito:</strong> {item.credit_line || "Não informado"}
        </p>
        {item.rights_statement && (
          <p>
            <strong>Direitos de uso:</strong> {item.rights_statement}
          </p>
        )}
        {downloadError && (
          <p role="alert" className={styles.fieldError}>
            {downloadError}
          </p>
        )}
      </div>
      <div className={styles.featuresDialogFooter}>
        <AuditHistoryLink entity="media" id={item.id} allowed={canReadAudit} />
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.secondaryButton}
          >
            <AdminIcon name="external" />
            Abrir em nova aba
          </a>
        )}
        <button
          className={styles.primaryButton}
          onClick={download}
          disabled={loading || downloading || !url}
        >
          {downloading ? (
            <span className={styles.spinner} />
          ) : (
            <AdminIcon name="download" />
          )}
          {downloading ? "Baixando…" : "Baixar arquivo"}
        </button>
      </div>
    </AdminDialog>
  );
}
