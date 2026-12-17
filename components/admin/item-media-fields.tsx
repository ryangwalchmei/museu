import { recordSearchTerms } from "lib/admin/option-search";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { CollectionItemRecord, MediaRecord } from "lib/admin/types";
import type { ItemMediaRecord } from "lib/admin/item-media";
import EntryItemPicker from "./entry-item-picker";
import MediaForm from "./media-form";
import MediaPreviewDialog from "./media-preview-dialog";
import AdminDialog from "./admin-dialog";
import styles from "styles/admin.module.css";

export default function ItemMediaFields({
  current,
  item,
  records,
  features,
  assets,
  ready,
  busy,
  uncertain,
  onCancel,
  onSave,
}: {
  current: ItemMediaRecord | null;
  item: CollectionItemRecord;
  records: ItemMediaRecord[];
  features: string[];
  assets: MediaRecord[];
  ready: boolean;
  busy: boolean;
  uncertain: boolean;
  onCancel: () => void;
  onSave: (input: Record<string, unknown>) => void;
}) {
  const [selected, setSelected] = useState(current?.media_asset_id ?? "");
  const [uploaded, setUploaded] = useState<MediaRecord[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [preview, setPreview] = useState<MediaRecord | null>(null);
  const [cover, setCover] = useState(current?.is_cover ?? false);
  const [isPublic, setIsPublic] = useState(current?.is_public ?? false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const uploadHeading = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const allAssets = [
    ...assets,
    ...uploaded.filter((asset) => !assets.some((row) => row.id === asset.id)),
  ];
  const asset = allAssets.find((row) => row.id === selected);
  const options = allAssets.filter(
    (row) =>
      row.id === current?.media_asset_id ||
      !records.some((link) => link.media_asset_id === row.id),
  );
  const otherCover = records.some(
    (row) => row.is_cover && row.id !== current?.id,
  );
  const canPublish =
    item.is_active &&
    item.publication_status === "published" &&
    !!asset?.publication_allowed;
  const disabled = busy || uncertain;

  useEffect(() => {
    heading.current?.focus();
  }, []);

  function select(id: string) {
    setSelected(id);
    setCover(false);
    setIsPublic(false);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const data = new FormData(event.currentTarget);
    const alt = String(data.get("alt_text") ?? "").trim();
    if (!selected || (isPublic && asset?.media_type === "image" && !alt)) {
      setError(
        !selected
          ? "Selecione uma mídia ou envie um novo arquivo."
          : "Descreva a imagem antes de publicá-la.",
      );
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    setError("");
    onSave({
      ...(!current ? { media_asset_id: selected } : {}),
      caption: String(data.get("caption") ?? "").trim() || null,
      alt_text: alt || null,
      position: Number(data.get("position")),
      is_cover: cover,
      is_public: isPublic,
    });
  }

  return (
    <>
      <form onSubmit={save} className={styles.identifierForm}>
        <h3 ref={heading} tabIndex={-1}>
          {current ? "Editar mídia do item" : "Adicionar mídia ao item"}
        </h3>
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
        <fieldset disabled={disabled} className={styles.identifierFields}>
          {current ? (
            <p>
              Arquivo:{" "}
              <strong>
                {asset?.original_filename ??
                  "Mídia vinculada (consulta indisponível)"}
              </strong>
            </p>
          ) : (
            <>
              <EntryItemPicker
                name="item-media-asset"
                label="Mídia *"
                hint="Pesquise um arquivo já cadastrado. Arquivos vinculados a este item não aparecem novamente."
                value={selected}
                options={options.map((row) => ({
                  id: row.id,
                  searchTerms: recordSearchTerms(row),
                  label: row.original_filename,
                }))}
                disabled={disabled || (!ready && uploaded.length === 0)}
                onChange={select}
                placeholder="Pesquisar por nome do arquivo…"
                emptyMessage="Nenhuma mídia disponível para esta pesquisa."
              />
              {!ready && (
                <p>
                  Consulta de arquivos indisponível. Verifique sua permissão de
                  leitura de mídias ou tente recarregar os arquivos.
                </p>
              )}
              {features.includes("create:media") && (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={disabled}
                  onClick={() => setUploading(true)}
                >
                  Enviar novo arquivo
                </button>
              )}
            </>
          )}
          {asset && features.includes("read:media") && (
            <button
              type="button"
              className={styles.secondaryButton}
              disabled={disabled}
              onClick={() => setPreview(asset)}
            >
              Pré-visualizar arquivo
            </button>
          )}
          <div className={styles.field}>
            <label htmlFor="item-media-caption">Legenda (opcional)</label>
            <textarea
              id="item-media-caption"
              name="caption"
              rows={2}
              defaultValue={current?.caption ?? ""}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="item-media-alt">Descrição acessível</label>
            <textarea
              id="item-media-alt"
              name="alt_text"
              rows={3}
              defaultValue={current?.alt_text ?? ""}
              aria-describedby="item-media-alt-help"
            />
            <p id="item-media-alt-help">
              Descreva o conteúdo visual para quem não pode ver a imagem.
              Obrigatória para imagens públicas.
            </p>
          </div>
          <div className={styles.field}>
            <label htmlFor="item-media-position">Posição *</label>
            <input
              id="item-media-position"
              name="position"
              type="number"
              min="0"
              max="2147483647"
              step="1"
              required
              defaultValue={
                current?.position ??
                (records.length
                  ? Math.min(
                      2147483647,
                      Math.max(...records.map((row) => row.position)) + 1,
                    )
                  : 0)
              }
            />
            <p>Menores números aparecem primeiro. A contagem começa em zero.</p>
          </div>
          <div className={styles.statusField}>
            <div>
              <label htmlFor="item-media-cover">Usar como capa do item</label>
              <p id="item-media-cover-help">
                {otherCover
                  ? current
                    ? "Ao salvar, esta imagem substituirá a capa atual. O arquivo anterior continuará vinculado ao item."
                    : "O item já possui uma capa. Salve o novo vínculo e depois use a opção Usar como capa, se tiver permissão para editar mídias do item."
                  : "Somente imagens podem ser capa. A capa também pode ser de uso interno."}
              </p>
            </div>
            <input
              id="item-media-cover"
              className={styles.switch}
              type="checkbox"
              role="switch"
              aria-describedby="item-media-cover-help"
              checked={cover}
              disabled={
                disabled ||
                (!cover &&
                  ((!current && otherCover) || asset?.media_type !== "image"))
              }
              onChange={(event) => setCover(event.target.checked)}
            />
          </div>
          <div className={styles.statusField}>
            <div>
              <label htmlFor="item-media-public">
                Exibir publicamente neste item
              </label>
              <p id="item-media-public-help">
                {!item.is_active || item.publication_status !== "published"
                  ? "O item precisa estar ativo e publicado para exibir esta mídia publicamente."
                  : !asset?.publication_allowed
                    ? "A mídia precisa ter autorização de publicação no cadastro de mídias."
                    : "Imagens públicas também precisam de descrição acessível."}
              </p>
            </div>
            <input
              id="item-media-public"
              className={styles.switch}
              type="checkbox"
              role="switch"
              aria-describedby="item-media-public-help"
              checked={isPublic}
              disabled={disabled || (!isPublic && !canPublish)}
              onChange={(event) => setIsPublic(event.target.checked)}
            />
          </div>
        </fieldset>
        <div className={styles.identifierActions}>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={busy}
            onClick={onCancel}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className={styles.primaryButton}
            disabled={disabled}
          >
            {busy ? "Salvando…" : "Salvar vínculo"}
          </button>
        </div>
      </form>
      {preview && (
        <MediaPreviewDialog item={preview} onClose={() => setPreview(null)} />
      )}
      {uploading && (
        <AdminDialog
          titleId="item-media-upload-title"
          initialFocus={uploadHeading}
          busy={uploadBusy}
          onClose={() => setUploading(false)}
        >
          <div className={styles.formBody}>
            <h2 id="item-media-upload-title" ref={uploadHeading} tabIndex={-1}>
              Enviar arquivo para o item
            </h2>
            <p>
              O arquivo será cadastrado em Mídias. Depois do envio, confira os
              dados e salve o vínculo com este item.
            </p>
          </div>
          <MediaForm
            canReadAgents={features.includes("read:agents")}
            onBusyChange={setUploadBusy}
            onCancel={() => setUploading(false)}
            onSaved={(row) => {
              setUploaded((rows) => [...rows, row]);
              select(row.id);
              setUploading(false);
              requestAnimationFrame(() => heading.current?.focus());
            }}
          />
        </AdminDialog>
      )}
    </>
  );
}
