import { useRef, useState } from "react";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import { isItemMedia } from "lib/admin/item-media";
import {
  createUploadBody,
  formatMediaSize,
  isMediaRecord,
  mediaResponseError,
  validateMediaFile,
} from "lib/admin/media";
import AdminDialog from "./admin-dialog";
import styles from "styles/admin.module.css";

type Upload = {
  file: File;
  mediaId?: string;
  status: "pending" | "sending" | "saved" | "error" | "uncertain" | "invalid";
  message: string;
};

export default function ItemMediaUpload({
  itemId,
  startPosition,
  onClose,
  onBusyChange,
}: {
  itemId: string;
  startPosition: number;
  onClose: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const lock = useRef(false);
  const nextPosition = useRef(startPosition);
  const [started, setStarted] = useState(false);
  const completed = uploads.filter((row) => row.status === "saved").length;
  const canSend =
    !uploads.some((row) => row.status === "uncertain") &&
    uploads.some((row) => ["pending", "error"].includes(row.status));

  async function send() {
    if (lock.current || !canSend) return;
    lock.current = true;
    setStarted(true);
    setBusy(true);
    onBusyChange(true);
    setError("");
    const queue = uploads.map((row) => ({ ...row }));
    const publish = () => setUploads(queue.map((row) => ({ ...row })));

    try {
      const viewer = await verifyAdminSession(
        AbortSignal.timeout(15000),
        "create:item_media",
      );
      if (!viewer.features.includes("create:media"))
        throw new AdminRequestError(
          "Você não tem permissão para enviar mídias.",
          403,
        );

      for (const row of queue) {
        if (!["pending", "error"].includes(row.status)) continue;
        let sent = false;
        row.status = "sending";
        row.message = row.mediaId ? "Vinculando ao item…" : "Enviando arquivo…";
        publish();

        try {
          if (nextPosition.current > 2147483647)
            throw new AdminRequestError(
              "O limite de posições foi atingido. Organize as mídias antes de continuar.",
              400,
            );
          if (!row.mediaId) {
            sent = true;
            const response = await fetch("/api/v1/media", {
              method: "POST",
              credentials: "same-origin",
              body: createUploadBody(row.file, {
                captured_at: null,
                credit_line: null,
                rights_statement: null,
                license_uri: null,
                publication_allowed: false,
              }),
              signal: AbortSignal.timeout(120000),
            });
            if (!response.ok)
              throw await mediaResponseError(
                response,
                "Não foi possível confirmar o envio.",
              );
            const asset: unknown = await response.json();
            if (!isMediaRecord(asset)) throw new Error();
            row.mediaId = asset.id;
            row.message = "Arquivo salvo. Vinculando ao item…";
            publish();
          }

          sent = true;
          const response = await fetch("/api/v1/item_media", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              item_id: itemId,
              media_asset_id: row.mediaId,
              position: nextPosition.current,
              caption: null,
              alt_text: null,
              is_cover: false,
              is_public: false,
            }),
            signal: AbortSignal.timeout(20000),
          });
          if (response.status >= 500) throw new Error();
          if (!response.ok) {
            const body = await response.json().catch(() => null);
            throw new AdminRequestError(
              body?.message || "Não foi possível vincular o arquivo.",
              response.status,
            );
          }
          const link: unknown = await response.json();
          if (
            !isItemMedia(link) ||
            link.item_id !== itemId ||
            link.media_asset_id !== row.mediaId
          )
            throw new Error();
          row.status = "saved";
          row.message = "Enviado e vinculado · Uso interno";
          nextPosition.current += 1;
        } catch (failure) {
          const uncertain = sent && !(failure instanceof AdminRequestError);
          row.status = uncertain ? "uncertain" : "error";
          row.message = uncertain
            ? row.mediaId
              ? "Arquivo salvo, mas o vínculo não foi confirmado. Feche e confira as mídias do item antes de vincular novamente."
              : "Envio não confirmado. Confira o cadastro de Mídias antes de enviar novamente."
            : `${row.mediaId ? "Arquivo salvo. Falha ao vincular: " : ""}${failure instanceof Error ? failure.message : "Tente novamente."}`;
          publish();
          if (
            uncertain ||
            (failure instanceof AdminRequestError &&
              [401, 403].includes(failure.status))
          )
            break;
        }
        publish();
      }
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Não foi possível verificar seu acesso.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  return (
    <AdminDialog
      className={styles.mediaBatchDialog}
      titleId="item-media-batch-title"
      initialFocus={heading}
      busy={busy}
      onClose={onClose}
    >
      <div className={styles.mediaBatchHeader}>
        <h2 id="item-media-batch-title" ref={heading} tabIndex={-1}>
          Enviar arquivos para o item
        </h2>
      </div>
      <div className={styles.mediaBatchBody}>
        <p>
          Selecione imagens, áudios ou vídeos. Os arquivos serão vinculados como
          uso interno, sem alterar a capa. Depois, você pode editar legendas,
          descrições acessíveis e dados de autoria.
        </p>
        {error && (
          <p role="alert" className={styles.errorNotice}>
            {error}
          </p>
        )}
        {!started && (
          <div className={styles.field}>
            <label htmlFor="item-media-files">Arquivos</label>
            <input
              className={styles.documentFileInput}
              id="item-media-files"
              type="file"
              multiple
              accept="image/*,audio/*,video/*"
              disabled={busy}
              aria-describedby="item-media-files-help"
              onChange={(event) => {
                setUploads(
                  Array.from(event.target.files ?? []).map((file) => {
                    const message = validateMediaFile(file);
                    return {
                      file,
                      status: message ? "invalid" : "pending",
                      message: message || "Aguardando envio",
                    };
                  }),
                );
              }}
            />
            <p id="item-media-files-help">
              Até 50 MB por arquivo. O envio ocorre um arquivo por vez.
            </p>
          </div>
        )}
        {uploads.length > 0 && (
          <>
            <p role="status" aria-live="polite">
              {completed} de {uploads.length} arquivos vinculados
              {busy ? " · Envio em andamento…" : ""}
            </p>
            <ul className={styles.mediaBatchList}>
              {uploads.map((row, index) => (
                <li key={index}>
                  <div>
                    <strong>{row.file.name}</strong>
                    <p>
                      {formatMediaSize(row.file.size)} · {row.message}
                    </p>
                  </div>
                  {!started && (
                    <button
                      type="button"
                      className={styles.secondaryButton}
                      onClick={() =>
                        setUploads((current) =>
                          current.filter((_, position) => position !== index),
                        )
                      }
                      aria-label={`Retirar ${row.file.name} da fila`}
                    >
                      Retirar da fila
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className={`${styles.identifierActions} ${styles.mediaBatchFooter}`}>
        <button
          type="button"
          className={styles.secondaryButton}
          disabled={busy}
          onClick={onClose}
        >
          {completed ? "Concluir" : "Fechar"}
        </button>
        {canSend && (
          <button
            type="button"
            className={styles.primaryButton}
            disabled={busy}
            onClick={() => void send()}
          >
            {busy
              ? "Enviando…"
              : started
                ? "Tentar pendentes novamente"
                : "Enviar e vincular arquivos"}
          </button>
        )}
      </div>
    </AdminDialog>
  );
}
