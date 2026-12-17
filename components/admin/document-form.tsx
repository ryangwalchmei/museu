import { recordSearchTerms } from "lib/admin/option-search";
import RelationshipPicker from "./relationship-picker";
import { AdminFormSection } from "./editor-layout";
import ui from "styles/admin-editor.module.css";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState, type FormEvent } from "react";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  accessLevelLabels,
  createDocumentUpload,
  DOCUMENT_FILE_ACCEPT,
  documentResponseError,
  isDocumentRecord,
  isDocumentUrl,
  validateDocumentFile,
} from "lib/admin/documents";
import type { DocumentRecord } from "lib/admin/types";
import type { AccessLevel, DocumentMetadata } from "models/core/document";
import useDocumentOptions from "hooks/use-document-options";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";

export const editorSections = [
  {
    id: "document-identity",
    title: "Identificação e acesso",
    description:
      "Dê um título ao documento, classifique seu tipo e defina quem pode consultá-lo.",
  },
  {
    id: "document-format",
    title: "Suporte e arquivo",
    description:
      "Indique se o documento é físico, um arquivo digital ou um link externo.",
  },
  {
    id: "document-context",
    title: "Contexto e localização",
    description:
      "Complete a data, a autoria e a localização para facilitar consultas futuras.",
  },
];

export default function DocumentForm({
  enhanced = false,
  item,
  canReadAgents,
  canReadLocations,
  initialTitle = "",
  embedded = false,
  onSaved,
  onCancel,
  onBusyChange,
}: {
  enhanced?: boolean;
  item?: DocumentRecord;
  canReadAgents: boolean;
  canReadLocations: boolean;
  initialTitle?: string;
  embedded?: boolean;
  onSaved?: (document: DocumentRecord) => void;
  onCancel?: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const router = useRouter();
  const options = useDocumentOptions(canReadAgents, canReadLocations);
  const [title, setTitle] = useState(item?.title ?? initialTitle);
  const [type, setType] = useState(item?.document_type ?? "");
  const [reference, setReference] = useState(item?.reference_number ?? "");
  const [date, setDate] = useState(item?.document_date?.slice(0, 10) ?? "");
  const [dateDescription, setDateDescription] = useState(
    item?.date_description ?? "",
  );
  const [authorTouched, setAuthorTouched] = useState(false);
  const [locationTouched, setLocationTouched] = useState(false);
  const [author, setAuthor] = useState(item?.author_agent_id ?? "");
  const [location, setLocation] = useState(item?.physical_location_id ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [access, setAccess] = useState<AccessLevel>(
    item?.access_level ?? "internal",
  );
  const [source, setSource] = useState(
    item?.storage_key ? "file" : item?.external_url ? "link" : "physical",
  );
  const [externalUrl, setExternalUrl] = useState(item?.external_url ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const errorRef = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const busy = saving || uncertain;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    setError("");
    let validation = "";
    if (!title.trim() || !type.trim())
      validation = "Informe o título e o tipo documental.";
    else if (!item && source === "file")
      validation = validateDocumentFile(file);
    if (source === "link" && !isDocumentUrl(externalUrl))
      validation =
        "Informe uma URL HTTP ou HTTPS válida, sem espaços nem credenciais.";
    if (validation) {
      setError(validation);
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    lock.current = true;
    setSaving(true);
    onBusyChange?.(true);
    let sent = false;
    try {
      const metadata: DocumentMetadata = {
        title: title.trim(),
        document_type: type.trim(),
        reference_number: reference.trim() || null,
        document_date: date
          ? date === item?.document_date?.slice(0, 10)
            ? item.document_date
            : new Date(`${date}T00:00:00.000Z`).toISOString()
          : null,
        date_description: dateDescription.trim() || null,
        description: description.trim() || null,
        external_url: source === "link" ? externalUrl.trim() : null,
        access_level: access,
        ...((options.agentsReady || authorTouched) &&
        author !== (item?.author_agent_id ?? "")
          ? { author_agent_id: author || null }
          : {}),
        ...((options.locationsReady || locationTouched) &&
        location !== (item?.physical_location_id ?? "")
          ? { physical_location_id: location || null }
          : {}),
      };
      const feature = item ? "update:documents" : "create:documents";
      const viewer = await verifyAdminSession(
        AbortSignal.timeout(15000),
        onSaved ? undefined : feature,
      );
      if (onSaved && !viewer.features.includes(feature))
        throw new AdminRequestError(
          "Você não tem permissão para salvar documentos.",
          403,
        );
      const uploading = !item && source === "file";
      sent = true;
      const response = await fetch(
        item
          ? `/api/v1/documents/${encodeURIComponent(item.id)}`
          : "/api/v1/documents",
        {
          method: item ? "PATCH" : "POST",
          credentials: "same-origin",
          ...(uploading
            ? {}
            : { headers: { "Content-Type": "application/json" } }),
          body: uploading
            ? createDocumentUpload(file!, metadata)
            : JSON.stringify(metadata),
          signal: AbortSignal.timeout(uploading ? 120000 : 20000),
        },
      );
      if (!response.ok)
        throw await documentResponseError(
          response,
          "Não foi possível salvar o documento.",
        );
      const result: unknown = await response.json();
      if (!isDocumentRecord(result)) throw new Error();
      if (onSaved) onSaved(result);
      else
        await router.push(
          `/admin/documentos?${item ? "atualizado" : "criada"}=${encodeURIComponent(result.id)}`,
        );
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar o salvamento. Consulte a listagem antes de tentar novamente para evitar duplicações.",
        );
      } else
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível salvar. Confira os dados e sua conexão e tente novamente.",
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
      className={
        embedded
          ? styles.documentEmbeddedForm
          : `${styles.panel} ${enhanced ? ui.form : ""}`
      }
      onSubmit={submit}
      aria-busy={saving}
    >
      {!embedded && (
        <div className={enhanced ? ui.hiddenHeading : styles.panelHeading}>
          <div>
            <h2>Informações do documento</h2>
            <p>Registre a identificação, a origem e as condições de acesso.</p>
          </div>
        </div>
      )}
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
                <Link href="/admin/documentos">Consultar documentos</Link>
              )}
            </div>
          </div>
        )}
        <AdminFormSection
          enhanced={enhanced}
          section={editorSections[0]}
          number={1}
        >
          <div className={styles.field}>
            <label htmlFor="document-title">
              Título <span>*</span>
            </label>
            <input
              id="document-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={255}
              required
              disabled={busy}
              placeholder="Ex.: Termo de doação da coleção"
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="document-type">
              Tipo documental <span>*</span>
            </label>
            <input
              id="document-type"
              value={type}
              onChange={(e) => setType(e.target.value)}
              maxLength={255}
              required
              disabled={busy}
              placeholder="Ex.: Termo de doação, inventário, relatório"
            />
            <p>Use a mesma denominação para documentos do mesmo tipo.</p>
          </div>
          <div className={styles.field}>
            <label htmlFor="document-reference">Número de referência</label>
            <input
              id="document-reference"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              maxLength={100}
              disabled={busy}
              placeholder="Ex.: DOC-2026-001"
            />
          </div>
          <div className={styles.field}>
            <label htmlFor="document-access">Nível de acesso</label>
            <select
              id="document-access"
              value={access}
              onChange={(e) => setAccess(e.target.value as AccessLevel)}
              disabled={busy}
            >
              {Object.entries(accessLevelLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <p>
              Interno e restrito são visíveis à equipe com acesso aos
              documentos. Público permite também a consulta por leitores
              públicos autorizados.
            </p>
          </div>
        </AdminFormSection>
        <AdminFormSection
          enhanced={enhanced}
          section={editorSections[1]}
          number={2}
        >
          {item?.storage_key ? (
            <div className={styles.asideNote}>
              <AdminIcon name="documents" />
              <p>
                Este documento possui um arquivo armazenado. A edição preserva o
                arquivo e altera apenas suas informações.
              </p>
            </div>
          ) : (
            <div className={styles.field}>
              <label htmlFor="document-source">Formato do registro</label>
              <select
                id="document-source"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                disabled={busy}
              >
                <option value="physical">
                  Sem arquivo digital / documento físico
                </option>
                {!item && <option value="file">Enviar arquivo</option>}
                <option value="link">Link externo</option>
              </select>
            </div>
          )}
          {!item && source === "file" && (
            <div className={styles.field}>
              <label htmlFor="document-file">
                Arquivo <span>*</span>
              </label>
              <input
                id="document-file"
                className={styles.documentFileInput}
                type="file"
                accept={DOCUMENT_FILE_ACCEPT}
                required
                disabled={busy}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <p>
                Até 50 MB. PDF, JPEG, PNG, TIFF, WebP, DOCX, XLSX, PPTX, ODT,
                ODS ou ODP.
              </p>
            </div>
          )}
          {source === "link" && (
            <div className={styles.field}>
              <label htmlFor="document-url">
                URL externa <span>*</span>
              </label>
              <input
                id="document-url"
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                maxLength={2048}
                required
                disabled={busy}
                placeholder="https://..."
              />
            </div>
          )}
        </AdminFormSection>
        <AdminFormSection
          enhanced={enhanced}
          section={editorSections[2]}
          number={3}
        >
          <div className={styles.field}>
            <label htmlFor="document-date">Data do documento</label>
            <input
              id="document-date"
              type="date"
              max="9999-12-31"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              disabled={busy}
            />
            <p>
              Se a data for aproximada, deixe este campo vazio e descreva-a
              abaixo.
            </p>
          </div>
          <div className={styles.field}>
            <label htmlFor="document-date-description">Descrição da data</label>
            <textarea
              id="document-date-description"
              value={dateDescription}
              onChange={(e) => setDateDescription(e.target.value)}
              maxLength={2000}
              rows={2}
              disabled={busy}
              placeholder="Ex.: Década de 1950"
            />
          </div>
          <div className={styles.field}>
            <RelationshipPicker
              resource="agents"
              name="author"
              label="Autor"
              value={author}
              onChange={setAuthor}
              onTouched={() => setAuthorTouched(true)}
              options={options.agents.map((option) => ({
                id: option.id,
                searchTerms: recordSearchTerms(option),
                label: option.name,
              }))}
              ready={options.agentsReady}
              disabled={busy}
              placeholder="Pesquisar…"
              hint="Opcional. Pesquise ou cadastre sem sair deste formulário."
            />
            <p>
              {!canReadAgents
                ? "Sua conta não pode consultar autores. O vínculo existente será preservado."
                : options.agentsError ||
                  (!options.agentsReady
                    ? "Carregando autores…"
                    : "Selecione a pessoa ou instituição responsável.")}
            </p>
          </div>
          <div className={styles.field}>
            <RelationshipPicker
              resource="locations"
              name="location"
              label="Localização física"
              value={location}
              onChange={setLocation}
              onTouched={() => setLocationTouched(true)}
              options={options.locations.map((option) => ({
                id: option.id,
                searchTerms: recordSearchTerms(option),
                label: option.name,
              }))}
              ready={options.locationsReady}
              disabled={busy}
              placeholder="Pesquisar…"
              hint="Opcional. Pesquise ou cadastre sem sair deste formulário."
            />
            <p>
              {!canReadLocations
                ? "Sua conta não pode consultar localizações. O vínculo existente será preservado."
                : options.locationsError ||
                  (!options.locationsReady
                    ? "Carregando localizações…"
                    : "Indique onde o original está guardado, quando houver.")}
            </p>
          </div>
          <div className={styles.field}>
            <label htmlFor="document-description">Descrição</label>
            <textarea
              id="document-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
              rows={5}
              disabled={busy}
            />
          </div>
        </AdminFormSection>
      </div>
      <div className={styles.formFooter}>
        {onCancel ? (
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={saving}
            onClick={onCancel}
          >
            Cancelar
          </button>
        ) : saving ? (
          <button type="button" className={styles.secondaryButton} disabled>
            Cancelar
          </button>
        ) : (
          <Link href="/admin/documentos" className={styles.secondaryButton}>
            Cancelar
          </Link>
        )}
        <button type="submit" className={styles.primaryButton} disabled={busy}>
          {saving ? (
            <span className={styles.spinner} />
          ) : (
            <AdminIcon name={item ? "check" : "plus"} />
          )}
          {saving
            ? "Salvando…"
            : item
              ? "Salvar alterações"
              : "Cadastrar documento"}
        </button>
      </div>
    </form>
  );
}
