import { recordSearchTerms } from "lib/admin/option-search";
import type { AcquisitionItemOption } from "lib/admin/acquisition-items";
import AcquisitionDraftItems, {
  type DraftAcquisitionItem,
} from "./acquisition-draft-items";
import CollectionItemCreateDialog from "./collection-item-create-dialog";
import AdminDialog from "./admin-dialog";
import AdminIcon from "./icons";
import DocumentForm from "./document-form";
import type { DocumentRecord } from "lib/admin/types";
import { adminReturnPath, savedAdminPath } from "lib/admin/navigation";
import Link from "next/link";
import { useRouter } from "next/router";
import { useRef, useState, type FormEvent } from "react";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  acquisitionMethodLabels,
  isAcquisition,
  entryResponseError,
  type AcquisitionView,
} from "lib/admin/acquisitions";
import useEntryOptions from "hooks/use-entry-options";
import AgentPicker from "./agent-picker";
import AgentCreateDialog from "./agent-create-dialog";
import EntryItemPicker from "./entry-item-picker";
import styles from "styles/admin.module.css";
import ui from "styles/acquisition-create.module.css";

export default function AcquisitionForm({
  item,
  features,
  guided = false,
}: {
  item?: AcquisitionView;
  features: string[];
  guided?: boolean;
}) {
  const router = useRouter();
  const [draftItems, setDraftItems] = useState<DraftAcquisitionItem[]>([]);
  const [createItemTitle, setCreateItemTitle] = useState<string | null>(null);
  const [createdItems, setCreatedItems] = useState<AcquisitionItemOption[]>([]);
  const lock = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [sourceId, setSourceId] = useState(item?.source_agent_id ?? "");
  const [documentId, setDocumentId] = useState(item?.title_document_id ?? "");
  const [agentName, setAgentName] = useState<string | null>(null);
  const [createdAgents, setCreatedAgents] = useState<
    { id: string; label: string }[]
  >([]);
  const [newDocument, setNewDocument] = useState<string | null>(null);
  const [createdDocuments, setCreatedDocuments] = useState<DocumentRecord[]>(
    [],
  );
  const [savingDocument, setSavingDocument] = useState(false);
  const documentHeading = useRef<HTMLHeadingElement>(null);
  const canReadAgents = features.includes("read:agents");
  const canReadDocuments = features.includes("read:documents");
  const options = useEntryOptions(canReadAgents, canReadDocuments);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    const input: Record<string, unknown> = {
      method: text("method"),
      acquisition_date: text("acquisition_date") || null,
      date_description: text("date_description") || null,
      total_amount: text("total_amount").replace(",", ".") || null,
      currency: text("currency").toUpperCase() || null,
      restrictions: text("restrictions") || null,
      notes: text("notes") || null,
    };
    if (
      options.agentsReady ||
      createdAgents.some((agent) => agent.id === sourceId)
    )
      input.source_agent_id = sourceId || null;
    if (
      options.documentsReady ||
      createdDocuments.some((document) => document.id === documentId)
    )
      input.title_document_id = documentId || null;
    if (
      !item &&
      features.includes("create:acquisition_items") &&
      draftItems.length
    ) {
      input.items = draftItems.map((row) => ({
        item_id: row.item.id,
        entry_item_id: row.entry_item_id || null,
        accessioned_on: row.accessioned_on || null,
        notes: row.notes.trim() || null,
      }));
    }
    lock.current = true;
    setSaving(true);
    setError("");
    let sent = false;
    try {
      await verifyAdminSession(
        AbortSignal.timeout(15000),
        item ? "update:acquisitions" : "create:acquisitions",
      );
      if (!item && draftItems.length) {
        await verifyAdminSession(
          AbortSignal.timeout(15000),
          "create:acquisition_items",
        );
      }
      sent = true;
      const response = await fetch(
        item
          ? `/api/v1/acquisitions/${encodeURIComponent(item.id)}`
          : "/api/v1/acquisitions",
        {
          method: item ? "PATCH" : "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
          signal: AbortSignal.timeout(20000),
        },
      );
      if (!response.ok) throw await entryResponseError(response);
      const saved: unknown = await response.json();
      if (!isAcquisition(saved)) throw new Error();
      await router.push(
        savedAdminPath(
          "/admin/aquisicoes",
          saved.id,
          router.query.retorno,
          item ? "atualizada" : "criada",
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
          "Não foi possível confirmar o salvamento. Consulte a listagem antes de tentar novamente.",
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

  const originFields = (
    <>
      <div className={styles.field}>
        <label htmlFor="acquisition-method">Forma de aquisição *</label>
        <select
          id="acquisition-method"
          name="method"
          required
          defaultValue={item?.method ?? ""}
        >
          <option value="" disabled>
            Selecione a forma de aquisição
          </option>
          {Object.entries(acquisitionMethodLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <AgentPicker
        name="acquisition-source"
        label="Cedente ou vendedor"
        hint="Quem doa, vende ou transfere os itens ao museu. Opcional."
        value={sourceId}
        agents={[...options.agents, ...createdAgents]}
        disabled={saving || uncertain}
        canRead={canReadAgents}
        ready={options.agentsReady}
        canCreate={features.includes("create:agents")}
        hasCreatedSelection={createdAgents.some(
          (agent) => agent.id === sourceId,
        )}
        onChange={setSourceId}
        onCreate={setAgentName}
      />
      <div className={styles.field}>
        <label htmlFor="acquisition-date">Data da aquisição</label>
        <input
          id="acquisition-date"
          name="acquisition_date"
          type="date"
          defaultValue={item?.acquisition_date ?? ""}
        />
        <p>
          Se a data exata for desconhecida, deixe em branco e use a descrição
          abaixo.
        </p>
      </div>
      <div className={styles.field}>
        <label htmlFor="acquisition-date-description">Descrição da data</label>
        <textarea
          id="acquisition-date-description"
          name="date_description"
          rows={2}
          maxLength={10000}
          defaultValue={item?.date_description ?? ""}
          placeholder="Ex.: aproximadamente em 1980"
        />
      </div>
    </>
  );
  const documentPicker = (
    <EntryItemPicker
      name="acquisition-document"
      label="Documento de transferência de propriedade"
      hint={
        canReadDocuments
          ? "Opcional. Selecione ou cadastre um documento que comprove a transferência. Documentos cadastrados permanecem salvos mesmo sem concluir a aquisição."
          : guided && !item
            ? "Você não tem permissão para consultar documentos. Este vínculo é opcional."
            : "Você não tem permissão para consultar documentos. O vínculo atual será preservado."
      }
      value={documentId}
      options={[
        ...options.documents,
        ...createdDocuments.map((document) => ({
          id: document.id,
          searchTerms: recordSearchTerms(document),
          label: document.title,
        })),
      ]}
      onChange={setDocumentId}
      disabled={
        saving ||
        uncertain ||
        (!options.documentsReady &&
          !createdDocuments.length &&
          !features.includes("create:documents"))
      }
      onCreate={
        features.includes("create:documents") ? setNewDocument : undefined
      }
      createLabel="Cadastrar novo documento"
    />
  );
  const documentationFields = (
    <>
      {guided ? (
        <div className={ui.wide}>{documentPicker}</div>
      ) : (
        documentPicker
      )}
      <div className={styles.field}>
        <label htmlFor="acquisition-amount">Valor total</label>
        <input
          id="acquisition-amount"
          name="total_amount"
          inputMode="decimal"
          pattern="[0-9]{1,16}([.,][0-9]{1,2})?"
          defaultValue={item?.total_amount ?? ""}
          placeholder="Ex.: 1500,00"
        />
        <p>Opcional. Use até duas casas decimais, sem separador de milhar.</p>
      </div>
      <div className={styles.field}>
        <label htmlFor="acquisition-currency">Moeda</label>
        <input
          id="acquisition-currency"
          name="currency"
          maxLength={3}
          pattern="[A-Za-z]{3}"
          defaultValue={item?.currency ?? ""}
          placeholder="BRL"
        />
        <p>
          Obrigatória quando houver valor. Use três letras, como BRL, USD ou
          EUR.
        </p>
      </div>
    </>
  );
  const observationFields = (
    <>
      <div className={styles.field}>
        <label htmlFor="acquisition-restrictions">Condições e restrições</label>
        <textarea
          id="acquisition-restrictions"
          name="restrictions"
          rows={3}
          maxLength={10000}
          defaultValue={item?.restrictions ?? ""}
        />
      </div>
      <div className={styles.field}>
        <label htmlFor="acquisition-notes">Observações internas</label>
        <textarea
          id="acquisition-notes"
          name="notes"
          rows={3}
          maxLength={10000}
          defaultValue={item?.notes ?? ""}
        />
      </div>
    </>
  );

  return (
    <>
      <form
        className={guided ? ui.form : styles.panel}
        onSubmit={submit}
        aria-busy={saving}
      >
        {!guided && (
          <div className={styles.panelHeading}>
            <h2>
              {item ? item.acquisition_number : "Informações da aquisição"}
            </h2>
          </div>
        )}
        <div className={guided ? ui.formBody : styles.formBody}>
          {!guided && (
            <p className={styles.requiredHint}>
              Os campos marcados com * são obrigatórios.
            </p>
          )}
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
          {options.error && <p role="alert">{options.error}</p>}
          <fieldset
            className={styles.entryItemFields}
            disabled={saving || uncertain}
          >
            {guided ? (
              <>
                <fieldset
                  className={ui.section}
                  id="acquisition-origin"
                  tabIndex={-1}
                >
                  <legend>
                    <span className={ui.sectionNumber}>01</span>Origem e data
                  </legend>
                  <p className={ui.sectionDescription}>
                    {item
                      ? "Confira a forma de aquisição, o cedente e as datas registradas."
                      : "Registre como os itens serão adquiridos e as datas conhecidas."}
                  </p>
                  {originFields}
                </fieldset>
                {!item && (
                  <AcquisitionDraftItems
                    items={draftItems}
                    createdItems={createdItems}
                    onChange={setDraftItems}
                    features={features}
                    disabled={saving || uncertain}
                    onCreate={setCreateItemTitle}
                  />
                )}
                <fieldset
                  className={ui.section}
                  id="acquisition-documentation"
                  tabIndex={-1}
                >
                  <legend>
                    <span className={ui.sectionNumber}>
                      {item ? "02" : "03"}
                    </span>
                    Documentação e valores
                  </legend>
                  <p className={ui.sectionDescription}>
                    Reúna as referências que ajudam a documentar a aquisição.
                  </p>
                  {documentationFields}
                </fieldset>
                <fieldset
                  className={ui.section}
                  id="acquisition-observations"
                  tabIndex={-1}
                >
                  <legend>
                    <span className={ui.sectionNumber}>
                      {item ? "03" : "04"}
                    </span>
                    Condições e observações
                  </legend>
                  <p className={ui.sectionDescription}>
                    Registre os acordos e as informações importantes para a
                    equipe.
                  </p>
                  {observationFields}
                </fieldset>
              </>
            ) : (
              <>
                {originFields}
                {documentationFields}
                {observationFields}
              </>
            )}
          </fieldset>
        </div>
        <div className={guided ? ui.footer : styles.formFooter}>
          {guided && (
            <p className={ui.saveHint}>
              <AdminIcon name="edit" />
              {item
                ? "As alterações manterão a aquisição em rascunho."
                : draftItems.length
                  ? "O rascunho e os vínculos serão salvos juntos."
                  : "O registro será salvo como rascunho."}
            </p>
          )}
          {saving ? (
            <button type="button" className={styles.secondaryButton} disabled>
              Voltar
            </button>
          ) : (
            <Link
              href={adminReturnPath(router.query.retorno, "/admin/aquisicoes")}
              className={styles.secondaryButton}
            >
              {uncertain ? "Consultar aquisições" : "Voltar"}
            </Link>
          )}
          <button
            type="submit"
            className={styles.primaryButton}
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
      {createItemTitle !== null && (
        <CollectionItemCreateDialog
          contextLabel="aquisição"
          initialTitle={createItemTitle}
          onClose={() => setCreateItemTitle(null)}
          onSaved={(saved) => {
            setCreatedItems((current) => [...current, saved]);
            setDraftItems((current) =>
              current.some((row) => row.item.id === saved.id)
                ? current
                : [
                    ...current,
                    {
                      item: saved,
                      entry_item_id: "",
                      accessioned_on: "",
                      notes: "",
                    },
                  ],
            );
            setCreateItemTitle(null);
          }}
        />
      )}
      {agentName !== null && (
        <AgentCreateDialog
          contextLabel="aquisição"
          initialName={agentName}
          onClose={() => setAgentName(null)}
          onSaved={(agent) => {
            setCreatedAgents((current) => [
              ...current,
              {
                id: agent.id,
                searchTerms: recordSearchTerms(agent),
                label: agent.name,
              },
            ]);
            setSourceId(agent.id);
            setAgentName(null);
          }}
        />
      )}
      {newDocument !== null && (
        <AdminDialog
          titleId="acquisition-document-title"
          initialFocus={documentHeading}
          busy={savingDocument}
          onClose={() => setNewDocument(null)}
          className={styles.documentCreateDialog}
        >
          <div className={styles.documentCreateHeader}>
            <h2
              id="acquisition-document-title"
              ref={documentHeading}
              tabIndex={-1}
            >
              Cadastrar documento
            </h2>
            <p>
              O documento será selecionado no formulário. Salve a aquisição para
              confirmar o vínculo.
            </p>
          </div>
          <DocumentForm
            embedded
            initialTitle={newDocument}
            canReadAgents={canReadAgents}
            canReadLocations={features.includes("read:locations")}
            onBusyChange={setSavingDocument}
            onCancel={() => setNewDocument(null)}
            onSaved={(document) => {
              setCreatedDocuments((current) => [...current, document]);
              setDocumentId(document.id);
              setNewDocument(null);
            }}
          />
        </AdminDialog>
      )}
    </>
  );
}
