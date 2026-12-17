import { recordSearchTerms } from "lib/admin/option-search";
import RelationshipPicker from "./relationship-picker";
import { AdminFormSection } from "./editor-layout";
import ui from "styles/admin-editor.module.css";
import { adminReturnPath, savedAdminPath } from "lib/admin/navigation";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState, type FormEvent } from "react";
import AgentPicker from "./agent-picker";
import AgentCreateDialog from "./agent-create-dialog";
import EntryItemPicker from "./entry-item-picker";
import useEntryOptions from "hooks/use-entry-options";
import useLoanExhibitions from "hooks/use-loan-exhibitions";
import AdminDialog from "./admin-dialog";
import DocumentForm from "./document-form";
import type { DocumentRecord } from "lib/admin/types";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  loanDirectionLabels,
  entryResponseError,
  isLoan,
  type LoanView,
} from "lib/admin/loans";
import styles from "styles/admin.module.css";

type AgentField = "counterparty_agent_id" | "contact_agent_id";

export const editorSections = [
  {
    id: "loan-identity",
    title: "Finalidade e participantes",
    description:
      "Defina a direção do empréstimo e identifique a outra parte envolvida.",
  },
  {
    id: "loan-period",
    title: "Período e exposição",
    description:
      "Organize as datas previstas e a exposição relacionada, quando houver.",
  },
  {
    id: "loan-documents",
    title: "Documentos e condições",
    description:
      "Reúna os documentos de referência, as condições acordadas e as observações internas.",
  },
];

export default function LoanForm({
  enhanced = false,
  item,
  features,
}: {
  enhanced?: boolean;
  item?: LoanView;
  features: string[];
}) {
  const router = useRouter();
  const lock = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const [exhibitionTouched, setExhibitionTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [agents, setAgents] = useState({
    counterparty_agent_id: item?.counterparty_agent_id ?? "",
    contact_agent_id: item?.contact_agent_id ?? "",
  });
  const [creating, setCreating] = useState<{
    field: AgentField;
    name: string;
  } | null>(null);
  const [createdAgents, setCreatedAgents] = useState<
    { id: string; label: string }[]
  >([]);
  const [direction, setDirection] = useState(item?.direction ?? "");
  const [exhibitionId, setExhibitionId] = useState(item?.exhibition_id ?? "");
  const [documents, setDocuments] = useState({
    agreement_document_id: item?.agreement_document_id ?? "",
    insurance_document_id: item?.insurance_document_id ?? "",
  });
  const [createdDocuments, setCreatedDocuments] = useState<DocumentRecord[]>(
    [],
  );
  const [newDocument, setNewDocument] = useState<{
    field: "agreement_document_id" | "insurance_document_id";
    title: string;
  } | null>(null);
  const [savingDocument, setSavingDocument] = useState(false);
  const documentHeading = useRef<HTMLHeadingElement>(null);
  const [startsOn, setStartsOn] = useState(item?.starts_on ?? "");
  const canReadAgents = features.includes("read:agents");
  const options = useEntryOptions(
    canReadAgents,
    features.includes("read:documents"),
  );
  const exhibitions = useLoanExhibitions(features.includes("read:exhibitions"));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "").trim();
    if (!agents.counterparty_agent_id) {
      setError("Selecione ou cadastre a outra parte envolvida no empréstimo.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    const data: Record<string, unknown> = {
      direction,
      purpose: text("purpose"),
      terms: text("terms") || null,
      notes: text("notes") || null,
      starts_on: text("starts_on") || null,
      due_on: text("due_on") || null,
    };
    for (const field of [
      "counterparty_agent_id",
      "contact_agent_id",
    ] as const) {
      if (
        options.agentsReady ||
        createdAgents.some((agent) => agent.id === agents[field])
      )
        data[field] = agents[field] || null;
    }
    for (const field of [
      "agreement_document_id",
      "insurance_document_id",
    ] as const) {
      if (
        options.documentsReady ||
        createdDocuments.some((document) => document.id === documents[field])
      )
        data[field] = documents[field] || null;
    }
    if (exhibitions.ready || exhibitionTouched)
      data.exhibition_id = exhibitionId || null;
    lock.current = true;
    setSaving(true);
    setError("");
    let sent = false;
    try {
      await verifyAdminSession(
        AbortSignal.timeout(15000),
        item ? "update:loans" : "create:loans",
      );
      sent = true;
      const response = await fetch(
        item ? `/api/v1/loans/${encodeURIComponent(item.id)}` : "/api/v1/loans",
        {
          method: item ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (!response.ok) throw await entryResponseError(response);
      const saved: unknown = await response.json();
      if (!isLoan(saved)) throw new Error();
      await router.push(
        savedAdminPath(
          "/admin/emprestimos",
          saved.id,
          router.query.retorno,
          item ? "atualizado" : "criado",
        ),
      );
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        void router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar o resultado. Consulte a listagem antes de tentar novamente.",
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
    }
  }

  return (
    <>
      <form
        className={`${styles.panel} ${enhanced ? ui.form : ""}`}
        onSubmit={submit}
      >
        <div className={enhanced ? ui.hiddenHeading : styles.panelHeading}>
          <h2>{item ? item.loan_number : "Informações do empréstimo"}</h2>
        </div>
        <div className={enhanced ? ui.formBody : styles.formBody}>
          <p className={styles.requiredHint}>* Campos obrigatórios</p>
          {error && (
            <div
              className={styles.errorNotice}
              role="alert"
              tabIndex={-1}
              ref={errorRef}
            >
              {error}
            </div>
          )}
          {(options.error || exhibitions.error) && (
            <p className={styles.errorNotice} role="alert">
              {options.error && (
                <button
                  type="button"
                  className={styles.secondaryButton}
                  onClick={options.reload}
                >
                  Tentar carregar opções novamente
                </button>
              )}
              {options.error || exhibitions.error} Os vínculos atuais serão
              preservados.
            </p>
          )}
          <fieldset
            className={`${styles.entryItemFields} ${styles.entryActionBody}`}
            disabled={saving || uncertain}
          >
            <AdminFormSection
              enhanced={enhanced}
              section={editorSections[0]}
              number={1}
            >
              <div className={styles.field}>
                <label htmlFor="loan-direction">Direção *</label>
                <select
                  id="loan-direction"
                  required
                  value={direction}
                  onChange={(event) => setDirection(event.target.value)}
                >
                  <option value="" disabled>
                    Selecione a direção
                  </option>
                  {Object.entries(loanDirectionLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <p>
                  {direction === "incoming"
                    ? "O museu receberá itens emprestados pela outra parte."
                    : direction === "outgoing"
                      ? "O museu emprestará itens à outra parte."
                      : "Considere a direção do empréstimo em relação ao museu."}
                </p>
              </div>
              <div className={styles.field}>
                <label htmlFor="loan-purpose">Finalidade *</label>
                <textarea
                  id="loan-purpose"
                  name="purpose"
                  required
                  rows={3}
                  defaultValue={item?.purpose ?? ""}
                  placeholder="Ex.: fotografias para a exposição Plantas e memórias da região"
                />
              </div>
              {(
                [
                  ["counterparty_agent_id", "Outra parte envolvida *"],
                  ["contact_agent_id", "Contato da outra parte"],
                ] as const
              ).map(([field, label]) => (
                <AgentPicker
                  key={field}
                  name={field}
                  label={label}
                  hint={
                    field === "counterparty_agent_id"
                      ? direction === "incoming"
                        ? "Quem emprestará os itens ao museu."
                        : direction === "outgoing"
                          ? "Quem receberá os itens emprestados pelo museu."
                          : "Pessoa ou instituição com quem o empréstimo será realizado."
                      : "Pessoa com quem a equipe pode tratar dos detalhes. Opcional."
                  }
                  value={agents[field]}
                  agents={[...options.agents, ...createdAgents]}
                  disabled={saving || uncertain}
                  canRead={canReadAgents}
                  ready={options.agentsReady}
                  canCreate={features.includes("create:agents")}
                  hasCreatedSelection={createdAgents.some(
                    (agent) => agent.id === agents[field],
                  )}
                  onChange={(value) =>
                    setAgents((current) => ({ ...current, [field]: value }))
                  }
                  onCreate={(name) => setCreating({ field, name })}
                />
              ))}
              {!item &&
                !canReadAgents &&
                !features.includes("create:agents") && (
                  <p className={styles.errorNotice}>
                    Para registrar um empréstimo, você precisa de permissão para
                    pesquisar ou cadastrar a outra parte envolvida.
                  </p>
                )}
            </AdminFormSection>
            <AdminFormSection
              enhanced={enhanced}
              section={editorSections[1]}
              number={2}
            >
              <div className={styles.field}>
                <label htmlFor="loan-start">Início previsto</label>
                <input
                  id="loan-start"
                  name="starts_on"
                  type="date"
                  value={startsOn}
                  onChange={(event) => setStartsOn(event.target.value)}
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="loan-due">Devolução prevista</label>
                <input
                  id="loan-due"
                  name="due_on"
                  type="date"
                  min={startsOn || undefined}
                  defaultValue={item?.due_on ?? ""}
                />
              </div>
              <RelationshipPicker
                resource="exhibitions"
                ready={exhibitions.ready}
                onTouched={() => setExhibitionTouched(true)}
                name="loan-exhibition"
                label="Exposição relacionada"
                hint={
                  features.includes("read:exhibitions")
                    ? "Opcional. Pesquise a exposição à qual o empréstimo se destina."
                    : "Sem permissão para consultar exposições. O vínculo atual será preservado."
                }
                value={exhibitionId}
                options={exhibitions.items
                  .filter((exhibition) => exhibition.status !== "cancelled")
                  .map((exhibition) => ({
                    id: exhibition.id,
                    searchTerms: recordSearchTerms(exhibition),
                    label: `${exhibition.code} · ${exhibition.title}`,
                  }))}
                onChange={setExhibitionId}
                disabled={saving || uncertain}
                placeholder="Pesquisar exposição…"
                emptyMessage="Nenhuma exposição disponível."
              />
            </AdminFormSection>
            <AdminFormSection
              enhanced={enhanced}
              section={editorSections[2]}
              number={3}
            >
              {(
                [
                  ["agreement_document_id", "Termo de empréstimo"],
                  ["insurance_document_id", "Documento de seguro"],
                ] as const
              ).map(([field, label]) => (
                <EntryItemPicker
                  key={field}
                  name={field}
                  label={label}
                  hint="Opcional, inclusive para aprovar e ativar. Selecione um documento existente ou cadastre um novo, conforme suas permissões. Documentos cadastrados permanecem salvos mesmo se você não concluir o empréstimo."
                  value={documents[field]}
                  options={[
                    ...options.documents,
                    ...createdDocuments.map((document) => ({
                      id: document.id,
                      searchTerms: recordSearchTerms(document),
                      label: document.title,
                    })),
                  ]}
                  onChange={(value) =>
                    setDocuments((current) => ({ ...current, [field]: value }))
                  }
                  disabled={
                    saving ||
                    uncertain ||
                    (!options.documentsReady &&
                      !createdDocuments.length &&
                      !features.includes("create:documents"))
                  }
                  onCreate={
                    features.includes("create:documents")
                      ? (title) => setNewDocument({ field, title })
                      : undefined
                  }
                  createLabel="Cadastrar novo documento"
                  placeholder="Pesquisar documento…"
                  emptyMessage="Nenhum documento encontrado."
                />
              ))}
              <div className={styles.field}>
                <label htmlFor="loan-terms">Condições acordadas</label>
                <textarea
                  id="loan-terms"
                  name="terms"
                  rows={4}
                  defaultValue={item?.terms ?? ""}
                  placeholder="Ex.: cuidados de transporte, acondicionamento e uso dos itens."
                />
              </div>
              <div className={styles.field}>
                <label htmlFor="loan-notes">Observações internas</label>
                <textarea
                  id="loan-notes"
                  name="notes"
                  rows={4}
                  maxLength={10000}
                  defaultValue={item?.notes ?? ""}
                />
              </div>
            </AdminFormSection>
          </fieldset>
        </div>
        <div className={styles.formFooter}>
          {saving ? (
            <button type="button" className={styles.secondaryButton} disabled>
              Voltar
            </button>
          ) : (
            <Link
              href={adminReturnPath(router.query.retorno, "/admin/emprestimos")}
              className={styles.secondaryButton}
            >
              {uncertain ? "Consultar empréstimos" : "Voltar"}
            </Link>
          )}
          <button
            className={styles.primaryButton}
            type="submit"
            disabled={saving || uncertain}
          >
            {saving
              ? "Salvando…"
              : item
                ? "Salvar alterações"
                : "Salvar rascunho"}
          </button>
        </div>
      </form>
      {creating && (
        <AgentCreateDialog
          contextLabel="ficha do empréstimo"
          initialName={creating.name}
          onClose={() => setCreating(null)}
          onSaved={(agent) => {
            setCreatedAgents((current) => [
              ...current,
              {
                id: agent.id,
                searchTerms: recordSearchTerms(agent),
                label: agent.name,
              },
            ]);
            setAgents((current) => ({
              ...current,
              [creating.field]: agent.id,
            }));
            setCreating(null);
          }}
        />
      )}
      {newDocument && (
        <AdminDialog
          titleId="loan-document-title"
          initialFocus={documentHeading}
          busy={savingDocument}
          onClose={() => setNewDocument(null)}
          className={styles.documentCreateDialog}
        >
          <div className={styles.documentCreateHeader}>
            <h2 id="loan-document-title" ref={documentHeading} tabIndex={-1}>
              Cadastrar documento
            </h2>
            <p>
              O documento será selecionado no formulário. Salve o empréstimo
              para confirmar o vínculo.
            </p>
          </div>
          <DocumentForm
            embedded
            initialTitle={newDocument.title}
            canReadAgents={canReadAgents}
            canReadLocations={features.includes("read:locations")}
            onBusyChange={setSavingDocument}
            onCancel={() => setNewDocument(null)}
            onSaved={(document) => {
              setCreatedDocuments((current) => [...current, document]);
              setDocuments((current) => ({
                ...current,
                [newDocument.field]: document.id,
              }));
              setNewDocument(null);
            }}
          />
        </AdminDialog>
      )}
    </>
  );
}
