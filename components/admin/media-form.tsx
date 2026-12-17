import { recordSearchTerms } from "lib/admin/option-search";
import RelationshipPicker from "./relationship-picker";
import { AdminFormSection } from "./editor-layout";
import ui from "styles/admin-editor.module.css";
import Link from "next/link";
import { useRouter } from "next/router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  createUploadBody,
  formatMediaSize,
  isMediaRecord,
  mediaResponseError,
  validateMediaFile,
  type MediaMetadata,
} from "lib/admin/media";
import { isMaterialReferenceUri } from "lib/admin/materials";
import type { MediaRecord } from "lib/admin/types";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

type Creator = { id: string; name: string };
export const editorSections = [
  {
    id: "media-file-section",
    title: "Arquivo",
    description: "Selecione o arquivo que será preservado na biblioteca.",
  },
  {
    id: "media-authorship",
    title: "Autoria e contexto",
    description: "Identifique a origem, a data de produção e os créditos.",
  },
  {
    id: "media-permissions",
    title: "Direitos e publicação",
    description:
      "Registre as condições de uso e confira a autorização de publicação.",
  },
];

export default function MediaForm({
  enhanced = false,
  media,
  canReadAgents,
  onSaved,
  onCancel,
  onBusyChange,
}: {
  enhanced?: boolean;
  media?: MediaRecord;
  canReadAgents: boolean;
  onSaved?: (media: MediaRecord) => void;
  onCancel?: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [filename, setFilename] = useState(media?.original_filename ?? "");
  const [creatorTouched, setCreatorTouched] = useState(false);
  const [creator, setCreator] = useState(media?.creator_agent_id ?? "");
  const [creators, setCreators] = useState<Creator[]>([]);
  const [creatorsReady, setCreatorsReady] = useState(false);
  const [creatorsError, setCreatorsError] = useState("");
  const [capturedAt, setCapturedAt] = useState(
    media?.captured_at?.slice(0, 19) ?? "",
  );
  const [credit, setCredit] = useState(media?.credit_line ?? "");
  const [rights, setRights] = useState(media?.rights_statement ?? "");
  const [license, setLicense] = useState(media?.license_uri ?? "");
  const [published, setPublished] = useState(
    media?.publication_allowed ?? false,
  );
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const lock = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const busy = saving || uncertain;

  useEffect(() => {
    if (!canReadAgents) return;
    const controller = new AbortController();
    async function load() {
      const response = await fetch("/api/v1/agents?include_inactive=true", {
        credentials: "same-origin",
        cache: "no-store",
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(15000),
        ]),
      });
      if (!response.ok) throw new Error();
      const data: unknown = await response.json();
      if (
        !Array.isArray(data) ||
        !data.every(
          (item) =>
            item &&
            typeof item.id === "string" &&
            typeof item.name === "string",
        )
      )
        throw new Error();
      if (!controller.signal.aborted) {
        setCreators(data);
        setCreatorsReady(true);
      }
    }
    void load().catch(() => {
      if (!controller.signal.aborted)
        setCreatorsError(
          "Não foi possível consultar os agentes. A autoria atual será preservada; você pode completar esse campo depois.",
        );
    });
    return () => controller.abort();
  }, [canReadAgents]);

  function chooseFile(next: File | null) {
    setFile(next);
    setErrors((current) => ({
      ...current,
      file: next ? validateMediaFile(next) : "",
    }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    const validation: Record<string, string> = {
      file: media ? "" : validateMediaFile(file),
      original_filename:
        media && !filename.trim() ? "Informe o nome do arquivo." : "",
      captured_at:
        capturedAt && Number.isNaN(new Date(`${capturedAt}Z`).getTime())
          ? "Informe uma data e hora válidas."
          : "",
      license_uri:
        license.trim() && !isMaterialReferenceUri(license)
          ? "Informe uma URL HTTP ou HTTPS válida."
          : "",
    };
    setErrors(validation);
    setError("");
    if (Object.values(validation).some(Boolean)) {
      requestAnimationFrame(() =>
        formRef.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus(),
      );
      return;
    }
    const metadata: MediaMetadata = {
      ...(media ? { original_filename: filename.trim() } : {}),
      ...((creatorsReady || creatorTouched) &&
      creator !== (media?.creator_agent_id ?? "")
        ? { creator_agent_id: creator || null }
        : {}),
      captured_at:
        media?.captured_at && capturedAt === media.captured_at.slice(0, 19)
          ? media.captured_at
          : capturedAt
            ? new Date(`${capturedAt}Z`).toISOString()
            : null,
      credit_line: credit.trim() || null,
      rights_statement: rights.trim() || null,
      license_uri: license.trim() || null,
      publication_allowed: published,
    };
    lock.current = true;
    setSaving(true);
    onBusyChange?.(true);
    let sent = false;
    try {
      const feature = media ? "update:media" : "create:media";
      const viewer = await verifyAdminSession(
        AbortSignal.timeout(15000),
        onSaved ? undefined : feature,
      );
      if (onSaved && !viewer.features.includes(feature)) {
        throw new AdminRequestError(
          "Você não tem permissão para salvar mídias.",
          403,
        );
      }
      sent = true;
      const response = await fetch(
        media
          ? `/api/v1/media/${encodeURIComponent(media.id)}`
          : "/api/v1/media",
        {
          method: media ? "PATCH" : "POST",
          credentials: "same-origin",
          ...(media
            ? {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(metadata),
              }
            : { body: createUploadBody(file!, metadata) }),
          signal: AbortSignal.timeout(media ? 20000 : 120000),
        },
      );
      if (!response.ok)
        throw await mediaResponseError(
          response,
          "Não foi possível salvar a mídia.",
        );
      const result: unknown = await response.json();
      if (!isMediaRecord(result)) throw new Error();
      if (onSaved) onSaved(result);
      else
        await router.push(
          `/admin/midias?${media ? "atualizada" : "criada"}=${encodeURIComponent(result.id)}`,
        );
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar o salvamento. Consulte a listagem antes de tentar novamente para evitar um envio duplicado.",
        );
      } else
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível verificar seu acesso. Confira sua conexão e tente novamente.",
        );
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      lock.current = false;
      setSaving(false);
      onBusyChange?.(false);
    }
  }

  return (
    <form
      ref={formRef}
      className={`${styles.panel} ${enhanced ? ui.form : ""}`}
      onSubmit={submit}
      noValidate
      aria-busy={saving}
    >
      <div className={enhanced ? ui.hiddenHeading : styles.panelHeading}>
        <div>
          <h2>{media ? "Informações da mídia" : "Arquivo e informações"}</h2>
          <p>Documente a origem e as condições de uso do arquivo.</p>
        </div>
        <span className={styles.formStep}>
          {media ? "EDIÇÃO" : "NOVO ENVIO"}
        </span>
      </div>
      <div className={enhanced ? ui.formBody : styles.formBody}>
        <p className={styles.requiredHint}>
          Os campos marcados com * são obrigatórios.
        </p>
        {error && (
          <div
            ref={errorRef}
            className={styles.errorNotice}
            role="alert"
            tabIndex={-1}
          >
            <AdminIcon name="info" />
            <div>
              {error}
              {uncertain && (
                <Link href="/admin/midias">
                  Consultar mídias <AdminIcon name="arrow" />
                </Link>
              )}
            </div>
          </div>
        )}
        <AdminFormSection
          enhanced={enhanced}
          section={
            media
              ? {
                  ...editorSections[0],
                  description:
                    "Atualize o nome de identificação do arquivo preservado.",
                }
              : editorSections[0]
          }
          number={1}
        >
          {!media ? (
            <div className={styles.field}>
              <label htmlFor="media-file">
                Arquivo <span>*</span>
              </label>
              <div
                className={styles.mediaUpload}
                onDragOver={(event) => {
                  event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (busy) return;
                  if (event.dataTransfer.files.length !== 1) {
                    setErrors((current) => ({
                      ...current,
                      file: "Envie um único arquivo por vez.",
                    }));
                    return;
                  }
                  chooseFile(event.dataTransfer.files[0]);
                }}
              >
                <AdminIcon name="upload" />
                <strong>
                  {file ? file.name : "Escolha ou arraste seu arquivo"}
                </strong>
                <p>
                  {file
                    ? formatMediaSize(file.size)
                    : "Imagens, áudios e vídeos · até 50 MB"}
                </p>
                <input
                  id="media-file"
                  name="file"
                  type="file"
                  accept="image/*,audio/*,video/*"
                  required
                  disabled={busy}
                  aria-invalid={!!errors.file}
                  aria-describedby="media-file-hint"
                  onChange={(event) =>
                    chooseFile(event.target.files?.[0] ?? null)
                  }
                />
              </div>
              <p
                id="media-file-hint"
                className={errors.file ? styles.fieldError : undefined}
              >
                {errors.file ||
                  "O arquivo será mantido no formato original. O envio pode levar alguns instantes."}
              </p>
            </div>
          ) : (
            <div className={styles.field}>
              <label htmlFor="media-filename">
                Nome do arquivo <span>*</span>
              </label>
              <input
                id="media-filename"
                name="original_filename"
                value={filename}
                disabled={busy}
                required
                aria-invalid={!!errors.original_filename}
                aria-describedby="media-filename-hint"
                onChange={(event) => setFilename(event.target.value)}
              />
              <p
                id="media-filename-hint"
                className={
                  errors.original_filename ? styles.fieldError : undefined
                }
              >
                {errors.original_filename ||
                  `${formatMediaSize(media.size_bytes)} · ${media.mime_type}. Alterar o nome não substitui o arquivo.`}
              </p>
            </div>
          )}
        </AdminFormSection>
        <AdminFormSection
          enhanced={enhanced}
          section={editorSections[1]}
          number={2}
        >
          <div className={styles.field}>
            <RelationshipPicker
              resource="agents"
              name="creator_agent_id"
              label="Agente criador"
              value={creator}
              onChange={setCreator}
              onTouched={() => setCreatorTouched(true)}
              options={creators.map((option) => ({
                id: option.id,
                searchTerms: recordSearchTerms(option),
                label: option.name,
              }))}
              ready={creatorsReady}
              disabled={busy}
              placeholder="Pesquisar agente…"
              hint="Opcional. Pesquise ou cadastre o responsável pela criação."
            />
            <p id="media-creator-hint">
              {creatorsError ||
                (!canReadAgents
                  ? "Sua conta não pode consultar agentes. Use o crédito para registrar a autoria conhecida."
                  : !creatorsReady
                    ? "Carregando agentes…"
                    : "Opcional. Selecione a pessoa ou instituição responsável pela criação.")}
            </p>
          </div>
          <div className={styles.field}>
            <label htmlFor="media-captured">
              Data e hora de produção (UTC)
            </label>
            <input
              id="media-captured"
              name="captured_at"
              type="datetime-local"
              step="1"
              value={capturedAt}
              disabled={busy}
              aria-invalid={!!errors.captured_at}
              aria-describedby="media-captured-hint"
              onChange={(event) => setCapturedAt(event.target.value)}
            />
            <p
              id="media-captured-hint"
              className={errors.captured_at ? styles.fieldError : undefined}
            >
              {errors.captured_at ||
                "Opcional. Informe em UTC; por exemplo, 12h em Fortaleza corresponde a 15h UTC."}
            </p>
          </div>
          <div className={styles.field}>
            <label htmlFor="media-credit">Crédito</label>
            <input
              id="media-credit"
              name="credit_line"
              value={credit}
              maxLength={4000}
              disabled={busy}
              placeholder="Ex.: Fotografia de Maria Silva / Museu Flora"
              onChange={(event) => setCredit(event.target.value)}
            />
          </div>
        </AdminFormSection>
        <AdminFormSection
          enhanced={enhanced}
          section={editorSections[2]}
          number={3}
        >
          <div className={styles.field}>
            <label htmlFor="media-rights">Direitos e condições de uso</label>
            <textarea
              id="media-rights"
              name="rights_statement"
              rows={4}
              maxLength={12000}
              value={rights}
              disabled={busy}
              placeholder="Informe a autorização, as restrições de uso e a atribuição necessária…"
              onChange={(event) => setRights(event.target.value)}
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="media-license">Link da licença</label>
            <input
              id="media-license"
              name="license_uri"
              type="url"
              maxLength={2048}
              value={license}
              placeholder="https://..."
              disabled={busy}
              aria-invalid={!!errors.license_uri}
              aria-describedby="media-license-hint"
              onChange={(event) => setLicense(event.target.value)}
            />
            <p
              id="media-license-hint"
              className={errors.license_uri ? styles.fieldError : undefined}
            >
              {errors.license_uri ||
                "Opcional. Endereço das condições de licenciamento do arquivo."}
            </p>
          </div>
          <div className={styles.statusField}>
            <div>
              <label htmlFor="media-published">Permitir publicação</label>
              <p>
                {published
                  ? "A mídia poderá ser consultada por quem tem acesso às mídias públicas. Confirme os direitos de uso antes de publicar."
                  : "A mídia permanece privada, disponível apenas para a equipe autorizada."}
              </p>
            </div>
            <input
              id="media-published"
              className={styles.switch}
              type="checkbox"
              role="switch"
              checked={published}
              disabled={busy}
              onChange={(event) => setPublished(event.target.checked)}
            />
          </div>
          {saving && (
            <p className={styles.mediaSaving} role="status">
              {media
                ? "Salvando as informações…"
                : "Enviando e processando o arquivo. Aguarde a confirmação antes de sair desta página."}
            </p>
          )}
        </AdminFormSection>
      </div>
      <div className={styles.formFooter}>
        {saving ? (
          <button type="button" className={styles.secondaryButton} disabled>
            Cancelar
          </button>
        ) : onCancel ? (
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={onCancel}
          >
            Cancelar
          </button>
        ) : (
          <Link href="/admin/midias" className={styles.secondaryButton}>
            Cancelar
          </Link>
        )}
        <button className={styles.primaryButton} type="submit" disabled={busy}>
          {saving ? (
            <span className={styles.spinner} />
          ) : (
            <AdminIcon name={media ? "check" : "upload"} />
          )}
          {saving
            ? media
              ? "Salvando…"
              : "Enviando…"
            : media
              ? "Salvar alterações"
              : "Enviar mídia"}
        </button>
      </div>
    </form>
  );
}
