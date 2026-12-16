import { AdminFormSection } from "./editor-layout";
import ui from "styles/admin-editor.module.css";
import { adminReturnPath, savedAdminPath } from "lib/admin/navigation";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import useEntryOptions from "hooks/use-entry-options";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  entryReasonLabels,
  entryReceiptTitle,
  entryResponseError,
  isEntryRecord,
  type EntryRecordView,
} from "lib/admin/entry-records";
import {
  createDocumentUpload,
  DOCUMENT_FILE_ACCEPT,
  documentResponseError,
  isDocumentRecord,
  validateDocumentFile,
} from "lib/admin/documents";
import AgentPicker from "./agent-picker";
import AgentCreateDialog from "./agent-create-dialog";
import type { AgentRecord } from "lib/admin/types";
import styles from "styles/admin.module.css";

export const editorSections = [
  {
    id: "entry-identity",
    title: "Identificação e origem",
    description:
      "Identifique o material, o motivo e as pessoas envolvidas na entrada.",
  },
  {
    id: "entry-documentation",
    title: "Comprovante de entrada",
    description:
      "Envie um arquivo ou selecione um documento existente, conforme suas permissões.",
  },
  {
    id: "entry-conditions",
    title: "Condições e observações",
    description:
      "Registre os acordos, as responsabilidades e o contexto do recebimento.",
  },
];

export default function EntryRecordForm({
  enhanced = false,
  item,
  features,
  receiptOnly = false,
  initialName = "",
  onSaved,
  onCancel,
  onBusyChange,
}: {
  enhanced?: boolean;
  item?: EntryRecordView;
  features: string[];
  receiptOnly?: boolean;
  initialName?: string;
  onSaved?: (record: EntryRecordView) => void;
  onCancel?: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const router = useRouter();
  const errorRef = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const canUpload = features.includes("create:documents");
  const [receiptMode, setReceiptMode] = useState(
    item?.receipt_document_id
      ? "existing"
      : canUpload
        ? "upload"
        : receiptOnly
          ? "existing"
          : "later",
  );
  const [file, setFile] = useState<File | null>(null);
  const titleOnly = !!item && item.status !== "draft" && !item.title;
  const [title, setTitle] = useState(item?.title ?? initialName);
  const documentTitle = entryReceiptTitle(title);
  const [uploaded, setUploaded] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const uploadedRef = useRef<{ id: string; title: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const canReadAgents = features.includes("read:agents");
  const canReadDocuments = features.includes("read:documents");
  const options = useEntryOptions(canReadAgents, canReadDocuments);

  const [agentField, setAgentField] = useState<
    "depositor_agent_id" | "owner_agent_id" | null
  >(null);
  const [agentValues, setAgentValues] = useState({
    depositor_agent_id: item?.depositor_agent_id ?? "",
    owner_agent_id: item?.owner_agent_id ?? "",
  });
  const [agentName, setAgentName] = useState("");
  const [createdAgents, setCreatedAgents] = useState<AgentRecord[]>([]);
  const agents = [
    ...options.agents,
    ...createdAgents
      .filter(
        (agent) => !options.agents.some((option) => option.id === agent.id),
      )
      .map((agent) => ({ id: agent.id, label: agent.name })),
  ];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    const form = new FormData(event.currentTarget);
    const input = Object.fromEntries(
      Array.from(form.entries()).map(([key, value]) => [
        key,
        String(value).trim() || null,
      ]),
    );
    if (receiptMode === "upload" && file && !uploadedRef.current) {
      const validation =
        validateDocumentFile(file) ||
        (!title.trim() ? "Informe o título da entrada." : "");
      if (validation) {
        setError(validation);
        requestAnimationFrame(() => errorRef.current?.focus());
        return;
      }
    }
    if (!titleOnly && receiptMode === "later") input.receipt_document_id = null;
    if (
      receiptOnly &&
      !uploadedRef.current &&
      !(receiptMode === "upload" ? file : input.receipt_document_id)
    ) {
      setError("Envie um arquivo ou selecione um documento existente.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    lock.current = true;
    setSaving(true);
    onBusyChange?.(true);
    setError("");
    let sent = false;
    let phase: "upload" | "entry" = "entry";
    try {
      const viewer = await verifyAdminSession(
        AbortSignal.timeout(15000),
        item ? "update:entry_records" : "create:entry_records",
      );
      if (receiptMode === "upload" && file && !uploadedRef.current) {
        if (!viewer.features.includes("create:documents"))
          throw new AdminRequestError(
            "Você não tem permissão para enviar documentos.",
            403,
          );
        phase = "upload";
        sent = true;
        setUploading(true);
        const uploadResponse = await fetch("/api/v1/documents", {
          method: "POST",
          credentials: "same-origin",
          body: createDocumentUpload(file, {
            title: documentTitle.trim(),
            document_type: "entry_receipt",
            access_level: "internal",
          }),
          signal: AbortSignal.timeout(60000),
        });
        if (!uploadResponse.ok)
          throw await documentResponseError(
            uploadResponse,
            "Não foi possível confirmar o envio do comprovante.",
          );
        const document: unknown = await uploadResponse.json();
        if (!isDocumentRecord(document)) throw new Error("Resposta inválida.");
        uploadedRef.current = { id: document.id, title: document.title };
        setUploaded(uploadedRef.current);
        setUploading(false);
        sent = false;
      }
      if (uploadedRef.current)
        input.receipt_document_id = uploadedRef.current.id;
      phase = "entry";
      sent = true;
      const response = await fetch(
        item
          ? `/api/v1/entry_records/${encodeURIComponent(item.id)}${receiptOnly ? "/receipt" : ""}`
          : "/api/v1/entry_records",
        {
          method: receiptOnly ? "POST" : item ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (!response.ok) throw await entryResponseError(response);
      const saved: unknown = await response.json();
      if (!isEntryRecord(saved)) throw new Error();
      if (onSaved) onSaved(saved);
      else
        await router.push(
          savedAdminPath(
            "/admin/entradas",
            saved.id,
            router.query.retorno,
            item ? "atualizado" : "criada",
          ),
        );
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          phase === "upload"
            ? "Não foi possível confirmar o envio do comprovante. A entrada não foi salva. Consulte Documentos ou peça à equipe para verificar o arquivo antes de tentar novamente, para evitar duplicidade."
            : "Não foi possível confirmar se os dados foram salvos. Volte à listagem e atualize antes de tentar novamente, para evitar duplicidade.",
        );
      } else
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível verificar seu acesso. Tente novamente.",
        );
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      lock.current = false;
      setSaving(false);
      onBusyChange?.(false);
      setUploading(false);
    }
  }

  return (
    <>
      <form
        className={`${styles.panel} ${enhanced ? ui.form : ""}`}
        onSubmit={submit}
        aria-busy={saving}
      >
        <div className={enhanced ? ui.hiddenHeading : styles.panelHeading}>
          <div>
            <h2>
              {receiptOnly ? "Adicionar comprovante" : "Informações da entrada"}
            </h2>
            <p>
              {receiptOnly
                ? "Envie o comprovante pendente ou selecione um documento já cadastrado."
                : "Registre o motivo, os responsáveis e as condições de entrada."}
            </p>
          </div>
          <span className={styles.formStep}>
            {item ? "EDIÇÃO" : "01 / CADASTRO"}
          </span>
        </div>
        <div className={enhanced ? ui.formBody : styles.formBody}>
          <p className={styles.requiredHint}>
            {receiptOnly
              ? "O comprovante será vinculado à entrada e registrado na auditoria."
              : "Salve primeiro o rascunho. Depois, confirme o recebimento. O número da entrada é gerado automaticamente."}
          </p>
          {error && (
            <div
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className={styles.errorNotice}
            >
              {error}
            </div>
          )}
          {options.error && (
            <button
              type="button"
              className={styles.secondaryButton}
              onClick={options.reload}
            >
              Tentar carregar opções novamente
            </button>
          )}
          {options.error && (
            <p role="alert" className={styles.fieldError}>
              {options.error}
            </p>
          )}
          {!receiptOnly && (
            <AdminFormSection
              enhanced={enhanced}
              section={editorSections[0]}
              number={1}
            >
              {!receiptOnly && (
                <div className={styles.field}>
                  <label htmlFor="entry-title">Título da entrada *</label>
                  <input
                    id="entry-title"
                    name="title"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    required
                    maxLength={200}
                    disabled={saving || uncertain}
                    readOnly={!!uploaded}
                    aria-describedby="entry-title-hint"
                    placeholder="Ex.: Oferta de doação de fotografias da família Silva"
                  />
                  <p id="entry-title-hint">
                    {titleOnly
                      ? "Complete o título deste registro antigo. Os demais dados serão preservados."
                      : "Use um título curto que identifique a entrada. Até 200 caracteres."}
                  </p>
                </div>
              )}
              {!receiptOnly && !titleOnly && (
                <>
                  <div className={styles.field}>
                    <label htmlFor="entry-reason">Motivo da entrada *</label>
                    <select
                      id="entry-reason"
                      name="entry_reason"
                      required
                      defaultValue={item?.entry_reason ?? ""}
                      disabled={saving || uncertain}
                    >
                      <option value="" disabled>
                        Selecione o motivo
                      </option>
                      {Object.entries(entryReasonLabels).map(
                        ([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ),
                      )}
                    </select>
                    <p>
                      Uma oferta de doação ou compra ainda não representa
                      incorporação ao acervo.
                    </p>
                  </div>
                  <div
                    className={`${styles.entryFields} ${enhanced ? ui.wide : ""}`}
                  >
                    {(
                      [
                        [
                          "depositor_agent_id",
                          "Quem entregou",
                          "Quem trouxe o material ao museu. Não precisa ser o proprietário nem ter conta no sistema.",
                        ],
                        [
                          "owner_agent_id",
                          "Proprietário informado",
                          "Quem foi informado como proprietário. Este vínculo não comprova nem transfere a propriedade.",
                        ],
                      ] as const
                    ).map(([field, label, hint]) => (
                      <AgentPicker
                        key={field}
                        name={field}
                        label={label}
                        hint={hint}
                        value={agentValues[field]}
                        agents={agents}
                        disabled={saving || uncertain}
                        canRead={canReadAgents}
                        ready={options.agentsReady}
                        canCreate={features.includes("create:agents")}
                        hasCreatedSelection={createdAgents.some(
                          (agent) => agent.id === agentValues[field],
                        )}
                        onChange={(value) =>
                          setAgentValues((current) => ({
                            ...current,
                            [field]: value,
                          }))
                        }
                        onCreate={(name) => {
                          setAgentName(name);
                          setAgentField(field);
                        }}
                      />
                    ))}
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="entry-return">Devolução prevista</label>
                    <input
                      id="entry-return"
                      name="expected_return_date"
                      type="date"
                      max="9999-12-31"
                      defaultValue={item?.expected_return_date ?? ""}
                      disabled={saving || uncertain}
                    />
                    <p>
                      Opcional. Informe apenas a data, quando houver previsão de
                      devolução.
                    </p>
                  </div>
                </>
              )}
            </AdminFormSection>
          )}
          {!titleOnly && (
            <AdminFormSection
              enhanced={enhanced}
              section={editorSections[1]}
              number={receiptOnly ? 1 : 2}
            >
              {!titleOnly && (
                <>
                  <div className={styles.field}>
                    <label htmlFor="entry-receipt-mode">
                      Comprovante de entrada
                    </label>
                    <select
                      id="entry-receipt-mode"
                      value={receiptMode}
                      onChange={(event) => setReceiptMode(event.target.value)}
                      disabled={saving || uncertain || !!uploaded}
                    >
                      {canUpload && (
                        <option value="upload">Enviar arquivo agora</option>
                      )}
                      {(canReadDocuments || item?.receipt_document_id) && (
                        <option value="existing">
                          Selecionar documento existente
                        </option>
                      )}
                      {!receiptOnly && (
                        <option value="later">Adicionar depois</option>
                      )}
                    </select>
                    <p>
                      {receiptOnly
                        ? "Selecione uma das opções para completar o comprovante pendente."
                        : "Opcional. O comprovante pode ser incluído agora ou depois, pela consulta da entrada."}
                    </p>
                    {!canUpload && (
                      <p>
                        Sua conta não tem permissão para enviar novos
                        documentos.
                      </p>
                    )}
                  </div>
                  {receiptMode === "upload" && (
                    <>
                      <div className={styles.field}>
                        <label htmlFor="entry-receipt-title">
                          Título do comprovante
                        </label>
                        <input
                          id="entry-receipt-title"
                          value={
                            title.trim()
                              ? documentTitle
                              : "Preencha o título da entrada"
                          }
                          readOnly
                          maxLength={255}

                          disabled={saving || uncertain || !!uploaded}
                        />
                      </div>
                      <div className={styles.field}>
                        <label htmlFor="entry-receipt-file">
                          Arquivo do comprovante
                        </label>
                        <input
                          id="entry-receipt-file"
                          className={styles.documentFileInput}
                          type="file"
                          accept={DOCUMENT_FILE_ACCEPT}
                          onChange={(event) =>
                            setFile(event.target.files?.[0] ?? null)
                          }
                          disabled={saving || uncertain || !!uploaded}
                          aria-describedby="entry-receipt-hint"
                        />
                        <p id="entry-receipt-hint">
                          PDF, imagens ou documentos de escritório, até 50 MB. O
                          arquivo será salvo em Documentos com acesso interno.
                          {receiptOnly
                            ? " Selecione o arquivo para vincular à entrada."
                            : " Sem arquivo selecionado, o rascunho será salvo sem um novo comprovante."}
                        </p>
                      </div>
                    </>
                  )}
                  {uploaded && (
                    <div className={styles.successNotice} role="status">
                      Comprovante “{uploaded.title}” enviado. Ao tentar salvar
                      novamente, este mesmo documento será reutilizado. Se sair
                      sem salvar a entrada, ele continuará disponível em
                      Documentos.
                    </div>
                  )}
                  {receiptMode === "existing" && (
                    <div className={styles.field}>
                      <label htmlFor="entry-document">
                        Documento existente
                      </label>
                      <select
                        id="entry-document"
                        name="receipt_document_id"
                        defaultValue={item?.receipt_document_id ?? ""}
                        disabled={
                          saving || uncertain || !options.documentsReady
                        }
                      >
                        <option value="">Sem comprovante vinculado</option>
                        {item?.receipt_document_id &&
                          !options.documents.some(
                            (document) =>
                              document.id === item.receipt_document_id,
                          ) && (
                            <option value={item.receipt_document_id}>
                              Documento vinculado (consulta indisponível)
                            </option>
                          )}
                        {options.documents.map((document) => (
                          <option key={document.id} value={document.id}>
                            {document.label}
                          </option>
                        ))}
                      </select>
                      <p>
                        {canReadDocuments
                          ? "Selecione um documento já cadastrado no museu."
                          : "Sem permissão para consultar documentos. O vínculo atual será preservado."}
                      </p>
                    </div>
                  )}
                </>
              )}
            </AdminFormSection>
          )}
          {!receiptOnly && !titleOnly && (
            <AdminFormSection
              enhanced={enhanced}
              section={editorSections[2]}
              number={3}
            >
              {!receiptOnly && !titleOnly && (
                <>
                  <div className={styles.field}>
                    <label htmlFor="entry-terms">Condições de entrada</label>
                    <textarea
                      id="entry-terms"
                      name="terms"
                      rows={3}
                      maxLength={10000}
                      defaultValue={item?.terms ?? ""}
                      disabled={saving || uncertain}
                      placeholder="Condições acordadas, prazos e responsabilidades…"
                    />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="entry-notes">Observações</label>
                    <textarea
                      id="entry-notes"
                      name="notes"
                      rows={3}
                      maxLength={10000}
                      defaultValue={item?.notes ?? ""}
                      disabled={saving || uncertain}
                    />
                  </div>
                </>
              )}
            </AdminFormSection>
          )}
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
            <Link
              href={adminReturnPath(router.query.retorno, "/admin/entradas")}
              className={styles.secondaryButton}
            >
              {uncertain ? "Voltar à listagem" : "Cancelar"}
            </Link>
          )}
          <button
            type="submit"
            className={styles.primaryButton}
            disabled={saving || uncertain}
          >
            {saving
              ? uploading
                ? "Enviando comprovante…"
                : "Salvando…"
              : receiptOnly
                ? "Vincular comprovante"
                : item
                  ? "Salvar alterações"
                  : "Salvar rascunho"}
          </button>
        </div>
      </form>
      {agentField && (
        <AgentCreateDialog
          initialName={agentName}
          onClose={() => setAgentField(null)}
          onSaved={(agent) => {
            setCreatedAgents((current) => [...current, agent]);
            setAgentValues((current) => ({
              ...current,
              [agentField]: agent.id,
            }));
            setAgentField(null);
          }}
        />
      )}
    </>
  );
}
