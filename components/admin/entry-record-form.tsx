import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import useEntryOptions from "hooks/use-entry-options";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  entryReasonLabels,
  entryResponseError,
  isEntryRecord,
  type EntryRecordView,
} from "lib/admin/entry-records";
import styles from "styles/admin.module.css";

export default function EntryRecordForm({
  item,
  features,
}: {
  item?: EntryRecordView;
  features: string[];
}) {
  const router = useRouter();
  const errorRef = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const canReadAgents = features.includes("read:agents");
  const canReadDocuments = features.includes("read:documents");
  const options = useEntryOptions(canReadAgents, canReadDocuments);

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
    lock.current = true;
    setSaving(true);
    setError("");
    let sent = false;
    try {
      await verifyAdminSession(
        AbortSignal.timeout(15000),
        item ? "update:entry_records" : "create:entry_records",
      );
      sent = true;
      const response = await fetch(
        item
          ? `/api/v1/entry_records/${encodeURIComponent(item.id)}`
          : "/api/v1/entry_records",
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
      if (!isEntryRecord(saved)) throw new Error();
      await router.push(
        `/admin/entradas?${item ? "atualizado" : "criada"}=${encodeURIComponent(saved.id)}`,
      );
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        await router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar se os dados foram salvos. Volte à listagem e atualize antes de tentar novamente, para evitar duplicidade.",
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
    <form className={styles.panel} onSubmit={submit} aria-busy={saving}>
      <div className={styles.panelHeading}>
        <div>
          <h2>Informações da entrada</h2>
          <p>Registre o motivo, os responsáveis e as condições de entrada.</p>
        </div>
        <span className={styles.formStep}>
          {item ? "EDIÇÃO" : "01 / CADASTRO"}
        </span>
      </div>
      <div className={styles.formBody}>
        <p className={styles.requiredHint}>
          Salve primeiro o rascunho. Depois, confirme o recebimento. O número da
          entrada é gerado automaticamente.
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
          <p role="alert" className={styles.fieldError}>
            {options.error}
          </p>
        )}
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
            {Object.entries(entryReasonLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <p>
            Uma oferta de doação ou compra ainda não representa incorporação ao
            acervo.
          </p>
        </div>
        <div className={styles.entryFields}>
          {(
            [
              [
                "depositor_agent_id",
                "Quem entregou",
                "Pessoa ou instituição que trouxe o material.",
              ],
              [
                "owner_agent_id",
                "Proprietário informado",
                "Pessoa ou instituição indicada como proprietária.",
              ],
            ] as const
          ).map(([field, label, hint]) => (
            <div className={styles.field} key={field}>
              <label htmlFor={`entry-${field}`}>{label}</label>
              <select
                id={`entry-${field}`}
                name={field}
                defaultValue={item?.[field] ?? ""}
                disabled={saving || uncertain || !options.agentsReady}
                aria-describedby={`entry-${field}-hint`}
              >
                <option value="">Não informado</option>
                {item?.[field] &&
                  !options.agents.some((agent) => agent.id === item[field]) && (
                    <option value={item[field]!}>
                      Vínculo atual (consulta indisponível)
                    </option>
                  )}
                {options.agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.label}
                  </option>
                ))}
              </select>
              <p id={`entry-${field}-hint`}>
                {canReadAgents
                  ? hint
                  : "Sem permissão para consultar agentes. O vínculo atual será preservado."}
              </p>
            </div>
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
        <div className={styles.field}>
          <label htmlFor="entry-document">Comprovante de entrada</label>
          <select
            id="entry-document"
            name="receipt_document_id"
            defaultValue={item?.receipt_document_id ?? ""}
            disabled={saving || uncertain || !options.documentsReady}
          >
            <option value="">Sem comprovante vinculado</option>
            {item?.receipt_document_id &&
              !options.documents.some(
                (document) => document.id === item.receipt_document_id,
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
      </div>
      <div className={styles.formFooter}>
        {saving ? (
          <button type="button" className={styles.secondaryButton} disabled>
            Cancelar
          </button>
        ) : (
          <Link href="/admin/entradas" className={styles.secondaryButton}>
            {uncertain ? "Voltar à listagem" : "Cancelar"}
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
  );
}
