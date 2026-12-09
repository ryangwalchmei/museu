import Link from "next/link";
import { useRouter } from "next/router";
import { withAdminReturn } from "lib/admin/navigation";
import useAcquisitionReadiness from "hooks/use-acquisition-readiness";
import { useRef, useState } from "react";
import useAcquisitionItems from "hooks/use-acquisition-items";
import type {
  AcquisitionItemAction,
  AcquisitionItemView,
} from "lib/admin/acquisition-items";
import { formatEntryDate, type AcquisitionView } from "lib/admin/acquisitions";
import AcquisitionItemForm from "./acquisition-item-form";
import AuditHistoryLink from "./audit-history-link";
import styles from "styles/admin.module.css";

export default function AcquisitionItemsPanel({
  acquisition,
  features,
  busy,
  onBusyChange,
  onApprove,
}: {
  acquisition: AcquisitionView;
  features: string[];
  busy: boolean;
  onBusyChange: (value: boolean) => void;
  onApprove: () => void;
}) {
  const router = useRouter();
  const canRead = features.includes("read:acquisition_items");
  const canReadCatalog = features.includes("read:collection_items");
  const data = useAcquisitionItems(acquisition.id, canRead, canReadCatalog);
  const [editor, setEditor] = useState<{
    action: AcquisitionItemAction;
    item?: AcquisitionItemView;
  } | null>(null);
  const [history, setHistory] = useState(false);
  const [notice, setNotice] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const active = data.items.filter((item) => !item.voided_at);
  const editable = acquisition.status === "draft" && !acquisition.voided_at;
  const candidates = data.catalog.items.filter(
    (item) =>
      item.is_active &&
      item.accession_status === "not_accessioned" &&
      !active.some((link) => link.item_id === item.id),
  );

  const canCheckEntries =
    features.includes("read:entry_items") &&
    features.includes("read:entry_records");
  const readiness = useAcquisitionReadiness(
    active,
    editable && canCheckEntries,
  );
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Fortaleza",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const problems = active.flatMap((link) => {
    const item = data.catalog.items.find((item) => item.id === link.item_id);
    const label = item?.title ?? "Item vinculado";
    const messages: string[] = [];
    if (
      data.catalog.ready &&
      (!item || !item.is_active || item.accession_status !== "not_accessioned")
    )
      messages.push(
        `${label}: selecione um item ativo e ainda não incorporado em Editar vínculo.`,
      );
    if (link.accessioned_on && link.accessioned_on > today)
      messages.push(
        `${label}: corrija a data futura de incorporação em Editar vínculo.`,
      );
    return messages;
  });

  function back(saved = false) {
    setEditor(null);
    if (saved) setNotice("Dados do vínculo salvos. A lista foi atualizada.");
    data.reload();
    requestAnimationFrame(() => heading.current?.focus());
  }

  return (
    <section
      className={styles.entryItemsPanel}
      aria-labelledby="acquisition-items-title"
    >
      <div className={styles.entryDetailsToolbar}>
        <h3 id="acquisition-items-title" ref={heading} tabIndex={-1}>
          Itens da aquisição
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
        <p>Você não tem permissão para consultar os itens desta aquisição.</p>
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
            {active.length === 1 ? "item vinculado" : "itens vinculados"}
          </p>
          {notice && (
            <p className={styles.successNotice} role="status">
              {notice}
            </p>
          )}
          {data.catalog.error && <p role="alert">{data.catalog.error}</p>}
          {editor ? (
            <AcquisitionItemForm
              key={`${editor.action}:${editor.item?.id ?? "new"}`}
              acquisitionId={acquisition.id}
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
              {editable && features.includes("create:acquisition_items") && (
                <div>
                  <button
                    type="button"
                    className={styles.primaryButton}
                    disabled={busy || !canReadCatalog || !data.catalog.ready}
                    onClick={() => {
                      setNotice("");
                      setEditor({ action: "create" });
                    }}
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
                  Nenhum item vinculado. Adicione os itens que serão
                  incorporados por esta aquisição.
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
                              : acquisition.status === "approved"
                                ? "Incorporado"
                                : "Vinculado"}
                          </span>
                        </div>
                        <p>{catalog?.record_code ?? item.item_id}</p>
                        <details>
                          <summary>Detalhes do vínculo</summary>
                          <dl>
                            <dt>Data de incorporação</dt>
                            <dd>
                              {item.accessioned_on
                                ? formatEntryDate(item.accessioned_on, true)
                                : "Não informada"}
                            </dd>
                            <dt>Vínculo de entrada</dt>
                            <dd>
                              {item.entry_item_id
                                ? "Associado a uma entrada"
                                : "Não informado"}
                            </dd>
                            <dt>Observações</dt>
                            <dd className={styles.entryText}>
                              {item.notes || "Não informadas"}
                            </dd>
                            {item.voided_at && (
                              <>
                                <dt>Invalidado em</dt>
                                <dd>{formatEntryDate(item.voided_at)}</dd>
                                <dt>Justificativa</dt>
                                <dd className={styles.entryText}>
                                  {item.void_reason}
                                </dd>
                              </>
                            )}
                          </dl>
                          <AuditHistoryLink
                            entity="acquisition_items"
                            id={item.id}
                            allowed={features.includes("read:audit_events")}
                          />
                        </details>
                        {editable && !item.voided_at && (
                          <div className={styles.entryItemActions}>
                            {features.includes("update:acquisition_items") && (
                              <button
                                type="button"
                                className={styles.secondaryButton}
                                disabled={busy}
                                onClick={() =>
                                  setEditor({ action: "update", item })
                                }
                              >
                                Editar vínculo
                              </button>
                            )}
                            {features.includes("void:acquisition_items") && (
                              <button
                                type="button"
                                className={styles.deleteLink}
                                disabled={busy}
                                onClick={() =>
                                  setEditor({ action: "void", item })
                                }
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
              {editable && features.includes("approve:acquisitions") && (
                <div className={styles.entryItemClosure}>
                  <p>
                    {active.length
                      ? "Confira os itens e os dados da aquisição. Ao aprovar, todos os itens válidos serão incorporados ao acervo."
                      : "Vincule pelo menos um item antes de aprovar a aquisição."}
                  </p>
                  <h4>Conferência para aprovação</h4>
                  <ul>
                    <li>
                      {active.length
                        ? "Há itens vinculados."
                        : "Vincule pelo menos um item."}
                    </li>
                    {problems.map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                    {readiness.checks.map((check) => (
                      <li key={check.linkId}>
                        {check.message}{" "}
                        {check.entryId && (
                          <Link
                            href={withAdminReturn(
                              `/admin/entradas?consulta=${check.entryId}`,
                              router.asPath,
                            )}
                          >
                            Consultar entrada
                          </Link>
                        )}
                      </li>
                    ))}
                    {!canCheckEntries &&
                      active.some((link) => link.entry_item_id) && (
                        <li>
                          As entradas serão verificadas ao aprovar. Você não tem
                          acesso à consulta completa delas.
                        </li>
                      )}
                    {!data.catalog.ready && (
                      <li>
                        O catálogo será verificado ao aprovar; a consulta prévia
                        não está disponível.
                      </li>
                    )}
                  </ul>
                  {readiness.loading && (
                    <p role="status">Conferindo recebimentos…</p>
                  )}
                  <p>
                    A aprovação verifica novamente os vínculos, os documentos e
                    a situação atual dos itens.
                  </p>
                  <button
                    type="button"
                    className={styles.secondaryButton}
                    disabled={busy || readiness.loading}
                    onClick={() => {
                      readiness.reload();
                      data.reload();
                    }}
                  >
                    Atualizar conferência
                  </button>
                  <button
                    type="button"
                    className={styles.primaryButton}
                    disabled={
                      busy ||
                      !active.length ||
                      readiness.loading ||
                      problems.length > 0 ||
                      readiness.checks.some((check) => check.blocked)
                    }
                    onClick={onApprove}
                  >
                    Aprovar aquisição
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
