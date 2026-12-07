import { useRef, useState } from "react";
import useEntryItems from "hooks/use-entry-items";
import {
  entryOutcomeLabels,
  type EntryItemAction,
  type EntryItemView,
} from "lib/admin/entry-items";
import { formatEntryDate, type EntryRecordView } from "lib/admin/entry-records";
import EntryItemForm from "./entry-item-form";
import AuditHistoryLink from "./audit-history-link";
import styles from "styles/admin.module.css";

export default function EntryItemsPanel({
  entry,
  features,
  busy,
  onBusyChange,
  onCloseEntry,
  onOpenDocument,
}: {
  entry: EntryRecordView;
  features: string[];
  busy: boolean;
  onBusyChange: (value: boolean) => void;
  onCloseEntry: () => void;
  onOpenDocument: (id: string) => void;
}) {
  const canRead = features.includes("read:entry_items");
  const canReadCatalog = features.includes("read:collection_items");
  const data = useEntryItems(entry.id, canRead, canReadCatalog);
  const [editor, setEditor] = useState<{
    action: EntryItemAction;
    item?: EntryItemView;
  } | null>(null);
  const [history, setHistory] = useState(false);
  const [notice, setNotice] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const active = data.items.filter((item) => !item.voided_at);
  const pending = active.filter((item) => item.outcome === "pending").length;
  const editable = !entry.voided_at && ["draft", "open"].includes(entry.status);
  const canChoose = canReadCatalog && data.catalog.ready;
  const candidates = data.catalog.items.filter(
    (item) =>
      item.is_active &&
      !active.some(
        (link) => link.item_id === item.id && link.id !== editor?.item?.id,
      ),
  );
  function back(saved = false) {
    setEditor(null);
    if (saved) setNotice("Dados do vínculo salvos. A lista foi atualizada.");
    data.reload();
    requestAnimationFrame(() => heading.current?.focus());
  }
  function open(action: EntryItemAction, item?: EntryItemView) {
    setNotice("");
    setEditor({ action, item });
  }

  return (
    <section
      className={styles.entryItemsPanel}
      aria-labelledby="entry-items-title"
    >
      <div className={styles.entryDetailsToolbar}>
        <h3 id="entry-items-title" ref={heading} tabIndex={-1}>
          Itens da entrada
        </h3>
        {canRead && !editor && (
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={busy || data.loading}
            onClick={data.reload}
          >
            Atualizar itens
          </button>
        )}
      </div>
      {!canRead ? (
        <p>Você não tem permissão para consultar os itens desta entrada.</p>
      ) : data.loading ? (
        <p role="status">Carregando itens…</p>
      ) : data.error ? (
        <div role="alert">
          <p>{data.error}</p>
          <button
            type="button"
            className={styles.secondaryButton}
            onClick={data.reload}
          >
            Tentar novamente
          </button>
        </div>
      ) : (
        <>
          <p>
            {active.length}{" "}
            {active.length === 1 ? "item vinculado" : "itens vinculados"} ·{" "}
            {pending} pendentes · {active.length - pending} resolvidos
          </p>
          {notice && (
            <p className={styles.successNotice} role="status">
              {notice}
            </p>
          )}
          {data.catalog.error && <p role="alert">{data.catalog.error}</p>}
          {editor ? (
            <EntryItemForm
              key={`${editor.action}:${editor.item?.id ?? "new"}`}
              entry={entry}
              action={editor.action}
              item={editor.item}
              options={candidates}
              features={features}
              onBusyChange={onBusyChange}
              onCancel={() => back()}
              onSaved={() => back(true)}
            />
          ) : (
            <>
              {editable && features.includes("create:entry_items") && (
                <div>
                  <button
                    type="button"
                    className={styles.primaryButton}
                    disabled={busy || !canChoose}
                    onClick={() => open("create")}
                  >
                    Vincular item
                  </button>
                  {!canReadCatalog && (
                    <p>
                      É necessário acesso à consulta dos itens do acervo para
                      selecionar um item.
                    </p>
                  )}
                </div>
              )}
              {!active.length && (
                <p>
                  Nenhum item vinculado. Vincule os itens recebidos para
                  acompanhar seu estado na chegada e o desfecho de cada um.
                </p>
              )}
              {entry.status === "draft" && active.length > 0 && (
                <p>
                  Confirme o recebimento da entrada para registrar a resolução
                  dos itens.
                </p>
              )}
              {data.items.some((item) => item.voided_at) && (
                <label className={styles.entryHistoryToggle}>
                  <input
                    type="checkbox"
                    checked={history}
                    onChange={(event) => setHistory(event.target.checked)}
                  />{" "}
                  Mostrar vínculos invalidados (
                  {data.items.length - active.length})
                </label>
              )}
              <ul className={styles.entryItemList}>
                {data.items
                  .filter((item) => history || !item.voided_at)
                  .map((item) => {
                    const catalog = data.catalog.items.find(
                      (option) => option.id === item.item_id,
                    );
                    const mutable = editable && !item.voided_at;
                    return (
                      <li key={item.id} className={styles.entryItemCard}>
                        <div className={styles.entryDetailsToolbar}>
                          <h4>
                            {catalog?.title ??
                              "Item vinculado (consulta indisponível)"}
                          </h4>
                          <span className={styles.entryStatus}>
                            {item.voided_at
                              ? "Vínculo invalidado"
                              : entryOutcomeLabels[item.outcome]}
                          </span>
                        </div>
                        <p>{catalog?.record_code ?? item.item_id}</p>
                        <details>
                          <summary>Detalhes do vínculo</summary>
                          <dl>
                            <dt>Estado na chegada</dt>
                            <dd>
                              {item.condition_on_arrival || "Não informado"}
                            </dd>
                            <dt>Partes e acessórios</dt>
                            <dd>
                              {item.completeness_notes || "Não informadas"}
                            </dd>
                            <dt>Observações</dt>
                            <dd>{item.notes || "Não informadas"}</dd>
                            {item.resolved_at && (
                              <>
                                <dt>Resolução</dt>
                                <dd>
                                  {entryOutcomeLabels[item.outcome]} ·{" "}
                                  {formatEntryDate(item.resolved_at)}
                                </dd>
                              </>
                            )}
                            {item.voided_at && (
                              <>
                                <dt>Invalidado em</dt>
                                <dd>{formatEntryDate(item.voided_at)}</dd>
                                <dt>Justificativa</dt>
                                <dd>{item.void_reason}</dd>
                              </>
                            )}
                            {item.supersedes_id && (
                              <>
                                <dt>Vínculo anterior</dt>
                                <dd>{item.supersedes_id}</dd>
                              </>
                            )}
                          </dl>
                          {item.resolution_document_id &&
                            (features.includes("read:documents") ? (
                              <button
                                type="button"
                                className={styles.secondaryButton}
                                disabled={busy}
                                onClick={() =>
                                  onOpenDocument(item.resolution_document_id!)
                                }
                              >
                                Ver documento de resolução
                              </button>
                            ) : (
                              <p>
                                Documento de resolução vinculado. Sua conta não
                                tem permissão para consultá-lo.
                              </p>
                            ))}
                          <AuditHistoryLink
                            entity="entry_items"
                            id={item.id}
                            allowed={features.includes("read:audit_events")}
                          />
                        </details>
                        {mutable && (
                          <div className={styles.entryItemActions}>
                            {item.outcome === "pending" &&
                              entry.status === "open" &&
                              features.includes("resolve:entry_items") && (
                                <button
                                  type="button"
                                  className={styles.primaryButton}
                                  disabled={busy}
                                  onClick={() => open("resolve", item)}
                                >
                                  Registrar resolução
                                </button>
                              )}
                            {item.outcome === "pending" &&
                              features.includes("update:entry_items") && (
                                <button
                                  type="button"
                                  className={styles.secondaryButton}
                                  disabled={busy}
                                  onClick={() => open("update", item)}
                                >
                                  Editar vínculo
                                </button>
                              )}
                            {item.outcome !== "accessioned" &&
                              features.includes("supersede:entry_items") && (
                                <button
                                  type="button"
                                  className={styles.secondaryButton}
                                  disabled={busy || !canChoose}
                                  onClick={() => open("supersede", item)}
                                >
                                  Retificar vínculo
                                </button>
                              )}
                            {item.outcome === "pending" &&
                              features.includes("void:entry_items") && (
                                <button
                                  type="button"
                                  className={styles.deleteLink}
                                  disabled={busy}
                                  onClick={() => open("void", item)}
                                >
                                  Invalidar vínculo
                                </button>
                              )}
                          </div>
                        )}
                      </li>
                    );
                  })}
              </ul>
              {entry.status === "open" &&
                !entry.voided_at &&
                features.includes("close:entry_records") && (
                  <div className={styles.entryItemClosure}>
                    <p>
                      {!active.length
                        ? "Vincule e resolva os itens antes de encerrar a entrada."
                        : pending
                          ? `Resolva os ${pending} itens pendentes antes de encerrar a entrada.`
                          : "Todos os itens válidos estão resolvidos. A entrada pode ser encerrada."}
                    </p>
                    <button
                      type="button"
                      className={styles.primaryButton}
                      disabled={busy || !active.length || pending > 0}
                      onClick={onCloseEntry}
                    >
                      Encerrar entrada
                    </button>
                  </div>
                )}
            </>
          )}
        </>
      )}
    </section>
  );
}
