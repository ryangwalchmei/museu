import AuditHistoryLink from "./audit-history-link";
/* eslint-disable @next/next/no-img-element -- Signed document URLs must not use the image optimizer. */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import type { DocumentRecord } from "lib/admin/types";
import { getDocumentDownloadUrl, isDocumentUrl } from "lib/admin/documents";
import { AdminRequestError } from "lib/admin/client";
import { formatMediaSize } from "lib/admin/media";
import useDocumentOptions from "hooks/use-document-options";
import AdminDialog from "./admin-dialog";
import AdminIcon from "./icons";
import { DocumentStatus } from "./document-ui";
import styles from "styles/admin.module.css";

export default function DocumentDetailsDialog({
  item,
  features,
  onClose,
}: {
  item: DocumentRecord;
  features: string[];
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const { replace } = useRouter();
  const options = useDocumentOptions(
    !!item.author_agent_id && features.includes("read:agents"),
    !!item.physical_location_id && features.includes("read:locations"),
  );
  const [previewFailed, setPreviewFailed] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(!!item.storage_key);
  const [downloading, setDownloading] = useState(false);
  const downloadController = useRef<AbortController | null>(null);
  const lock = useRef(false);
  useEffect(() => {
    if (!item.storage_key) return;
    const controller = new AbortController();
    void getDocumentDownloadUrl(
      item.id,
      AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
    )
      .then((value) => {
        if (!controller.signal.aborted) setUrl(value);
      })
      .catch(async (failure) => {
        if (controller.signal.aborted) return;
        if (failure instanceof AdminRequestError && failure.status === 401) {
          await replace("/auth/login");
          return;
        }
        setError(
          failure instanceof Error
            ? failure.message
            : "Não foi possível preparar o arquivo.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [item.id, item.storage_key, attempt, replace]);
  useEffect(() => () => downloadController.current?.abort(), []);
  async function download() {
    if (lock.current) return;
    lock.current = true;
    setDownloading(true);
    setError("");
    const controller = new AbortController();
    downloadController.current = controller;
    try {
      const freshUrl = await getDocumentDownloadUrl(
        item.id,
        AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        true,
      );
      if (controller.signal.aborted) return;
      const anchor = document.createElement("a");
      anchor.href = freshUrl;
      anchor.download = item.title;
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
      setError("Não foi possível baixar o documento. Tente novamente.");
    } finally {
      lock.current = false;
      if (!controller.signal.aborted) setDownloading(false);
    }
  }
  const author = options.agents.find(
    (option) => option.id === item.author_agent_id,
  )?.name;
  const location = options.locations.find(
    (option) => option.id === item.physical_location_id,
  )?.name;
  return (
    <AdminDialog
      titleId="document-details-title"
      className={item.storage_key ? styles.documentPreviewDialog : undefined}
      initialFocus={closeRef}
      busy={downloading}
      onClose={onClose}
    >
      <div className={styles.mediaPreviewHeading}>
        <div>
          <p className={styles.eyebrow}>DOCUMENTO DO ACERVO</p>
          <h2 id="document-details-title">{item.title}</h2>
        </div>
        <button
          ref={closeRef}
          type="button"
          className={styles.iconButton}
          onClick={onClose}
          disabled={downloading}
          aria-label="Fechar documento"
        >
          <AdminIcon name="close" />
        </button>
      </div>
      {url && !loading && (
        <section
          className={styles.documentPreview}
          aria-label="Prévia do documento"
        >
          <h3>Prévia do documento</h3>
          {previewFailed ? (
            <p role="status">
              Não foi possível exibir a prévia. Use “Abrir arquivo” ou “Baixar
              arquivo”.
            </p>
          ) : item.mime_type === "application/pdf" ? (
            <iframe
              src={url}
              title={`Prévia de ${item.title}`}
              referrerPolicy="no-referrer"
              onError={() => setPreviewFailed(true)}
            />
          ) : ["image/jpeg", "image/png", "image/webp"].includes(
              item.mime_type ?? "",
            ) ? (
            <img
              src={url}
              alt={`Prévia de ${item.title}`}
              referrerPolicy="no-referrer"
              onError={() => setPreviewFailed(true)}
            />
          ) : (
            <p>
              A prévia deste formato não está disponível no navegador. Use
              “Abrir arquivo” ou “Baixar arquivo”.
            </p>
          )}
          {item.mime_type === "application/pdf" && !previewFailed && (
            <p>
              Se o navegador não exibir o PDF, use “Abrir arquivo” ou “Baixar
              arquivo”.
            </p>
          )}
        </section>
      )}
      <div className={styles.documentDetails}>
        <AuditHistoryLink
          entity="documents"
          id={item.id}
          allowed={features.includes("read:audit_events")}
        />
        <DocumentStatus access={item.access_level} />
        <dl>
          <dt>Tipo documental</dt>
          <dd>{item.document_type}</dd>
          <dt>Número de referência</dt>
          <dd>{item.reference_number || "Não informado"}</dd>
          <dt>Data do documento</dt>
          <dd>
            {item.document_date
              ? new Intl.DateTimeFormat("pt-BR", {
                  dateStyle: "short",
                  timeZone: "UTC",
                }).format(new Date(item.document_date))
              : "Não informada"}
          </dd>
          <dt>Descrição da data</dt>
          <dd>{item.date_description || "Não informada"}</dd>
          <dt>Autor</dt>
          <dd>
            {item.author_agent_id
              ? author || "Autor vinculado (consulta indisponível)"
              : "Não informado"}
          </dd>
          <dt>Localização física</dt>
          <dd>
            {item.physical_location_id
              ? location || "Localização vinculada (consulta indisponível)"
              : "Não informada"}
          </dd>
          <dt>Descrição</dt>
          <dd>{item.description || "Sem descrição"}</dd>
          <dt>Arquivo digital</dt>
          <dd>
            {item.storage_key
              ? `${item.storage_key.split(".").pop()?.toUpperCase()} · ${formatMediaSize(item.size_bytes ?? 0)}`
              : item.external_url
                ? "Disponível em link externo"
                : "Não cadastrado"}
          </dd>
        </dl>
        {item.external_url && isDocumentUrl(item.external_url) && (
          <a
            href={item.external_url.trim()}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.secondaryButton}
          >
            <AdminIcon name="external" />
            Abrir link externo
          </a>
        )}
        {loading && <p role="status">Preparando arquivo…</p>}
        {error && (
          <div role="alert">
            <p className={styles.fieldError}>{error}</p>
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={downloading}
              onClick={() => {
                setPreviewFailed(false);
                setLoading(true);
                setError("");
                setUrl("");
                setAttempt((value) => value + 1);
              }}
            >
              Tentar novamente
            </button>
          </div>
        )}
      </div>
      {item.storage_key && (
        <div className={styles.featuresDialogFooter}>
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.secondaryButton}
            >
              <AdminIcon name="external" />
              Abrir arquivo
            </a>
          )}
          <button
            type="button"
            className={styles.primaryButton}
            onClick={download}
            disabled={loading || downloading || !url}
          >
            <AdminIcon name="download" />
            {downloading ? "Baixando…" : "Baixar arquivo"}
          </button>
        </div>
      )}
    </AdminDialog>
  );
}
