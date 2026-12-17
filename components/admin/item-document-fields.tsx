import { recordSearchTerms } from "lib/admin/option-search";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { DocumentRecord } from "lib/admin/types";
import {
  type ItemDocumentRecord,
  relationshipLabels,
} from "lib/admin/item-documents";
import EntryItemPicker from "./entry-item-picker";
import DocumentForm from "./document-form";
import AdminDialog from "./admin-dialog";
import styles from "styles/admin.module.css";

export default function ItemDocumentFields({
  current,
  features,
  documents,
  documentsReady,
  busy,
  uncertain,
  onCancel,
  onSave,
}: {
  current: ItemDocumentRecord | null;
  features: string[];
  documents: DocumentRecord[];
  documentsReady: boolean;
  busy: boolean;
  uncertain: boolean;
  onCancel: () => void;
  onSave: (input: Record<string, unknown>) => void;
}) {
  const [selected, setSelected] = useState(current?.document_id ?? "");
  const [created, setCreated] = useState<DocumentRecord[]>([]);
  const [newTitle, setNewTitle] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const createHeading = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const canCreate = features.includes("create:documents");
  const options = [
    ...documents,
    ...created.filter((doc) => !documents.some((row) => row.id === doc.id)),
  ];
  const disabled = busy || uncertain || creating;
  useEffect(() => {
    heading.current?.focus();
  }, []);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    if (!selected) {
      setError("Selecione ou cadastre um documento antes de salvar o vínculo.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    const data = new FormData(event.currentTarget);
    onSave({
      ...(!current ? { document_id: selected } : {}),
      relationship_type: String(data.get("relationship_type")),
      notes: String(data.get("notes") ?? "").trim() || null,
    });
  }

  return (
    <>
      <form className={styles.identifierForm} onSubmit={save}>
        <h3 ref={heading} tabIndex={-1}>
          {current
            ? "Editar vínculo de documento"
            : "Vincular documento ao item"}
        </h3>
        {error && (
          <p
            role="alert"
            ref={errorRef}
            tabIndex={-1}
            className={styles.errorNotice}
          >
            {error}
          </p>
        )}
        <fieldset className={styles.identifierFields} disabled={disabled}>
          {current ? (
            <p>
              Documento:{" "}
              <strong>
                {options.find((doc) => doc.id === selected)?.title ??
                  "Documento vinculado (consulta indisponível)"}
              </strong>
            </p>
          ) : (
            <>
              <EntryItemPicker
                name="item-document"
                label="Documento *"
                hint="Pesquise pelo título ou cadastre um novo documento. O cadastro será mantido mesmo se você cancelar o vínculo."
                value={selected}
                options={options.map((doc) => ({
                  id: doc.id,
                  searchTerms: recordSearchTerms(doc),
                  label: doc.title,
                }))}
                disabled={
                  disabled || (!documentsReady && !created.length && !canCreate)
                }
                onChange={setSelected}
                onCreate={canCreate ? setNewTitle : undefined}
                createLabel="Cadastrar novo documento"
                placeholder="Pesquisar documento…"
                emptyMessage="Nenhum documento encontrado."
              />
              {!documentsReady && (
                <p>
                  A consulta de documentos está indisponível.{" "}
                  {canCreate
                    ? "Você ainda pode cadastrar um novo documento pela pesquisa."
                    : "Verifique sua permissão de leitura ou recarregue os documentos."}
                </p>
              )}
              {created.some((doc) => doc.id === selected) && (
                <p role="status">
                  Documento cadastrado. Confirme abaixo a relação com o item e
                  salve o vínculo.
                </p>
              )}
            </>
          )}
          <div className={styles.field}>
            <label htmlFor="item-document-relationship">
              Tipo de relação *
            </label>
            <select
              id="item-document-relationship"
              name="relationship_type"
              defaultValue={current?.relationship_type ?? "reference"}
              required
            >
              {Object.entries(relationshipLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <p>
              Indique como este documento se relaciona com o item do acervo.
            </p>
          </div>
          <div className={styles.field}>
            <label htmlFor="item-document-notes">
              Observações internas (opcional)
            </label>
            <textarea
              id="item-document-notes"
              name="notes"
              defaultValue={current?.notes ?? ""}
              rows={3}
            />
            <p>Estas observações não aparecem na consulta pública.</p>
          </div>
        </fieldset>
        <div className={styles.identifierActions}>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={busy || creating}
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
      {newTitle !== null && (
        <AdminDialog
          className={styles.documentCreateDialog}
          titleId="item-document-create-title"
          initialFocus={createHeading}
          busy={creating}
          onClose={() => setNewTitle(null)}
        >
          <div className={styles.documentCreateHeader}>
            <h2
              id="item-document-create-title"
              ref={createHeading}
              tabIndex={-1}
            >
              Cadastrar documento
            </h2>
            <p>
              Depois de cadastrar, você volta ao vínculo sem perder os dados
              preenchidos.
            </p>
          </div>
          <DocumentForm
            embedded
            initialTitle={newTitle}
            canReadAgents={features.includes("read:agents")}
            canReadLocations={features.includes("read:locations")}
            onBusyChange={setCreating}
            onCancel={() => setNewTitle(null)}
            onSaved={(doc) => {
              setCreated((rows) => [...rows, doc]);
              setSelected(doc.id);
              setNewTitle(null);
              setError("");
            }}
          />
        </AdminDialog>
      )}
    </>
  );
}
