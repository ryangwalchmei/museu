import Link from "next/link";
import { useRouter } from "next/router";
import { withAdminReturn } from "lib/admin/navigation";
import { useRef, useState } from "react";
import useLoanItems from "hooks/use-loan-items";
import {
  availableLoanItemActions,
  formatLoanValue,
  loanActionLabels,
  loanItemActionLabels,
  loanItemStatusLabels,
  loanReadiness,
  type LoanAction,
  type LoanItemAction,
  type LoanItemView,
} from "lib/admin/loan-items";
import { formatEntryDate, type LoanView } from "lib/admin/loans";
import LoanItemForm from "./loan-item-form";
import AuditHistoryLink from "./audit-history-link";
import styles from "styles/admin.module.css";

export default function LoanItemsPanel({
  loan,
  features,
  busy,
  onBusyChange,
  onEditingChange,
  onAction,
  onRefresh,
}: {
  loan: LoanView;
  features: string[];
  busy: boolean;
  onBusyChange: (value: boolean) => void;
  onEditingChange: (value: boolean) => void;
  onAction: (action: LoanAction) => void;
  onRefresh: () => void;
}) {
  const router = useRouter();
  const canRead = features.includes("read:loan_items");
  const canReadCatalog = features.includes("read:collection_items");
  const data = useLoanItems(loan.id, canRead, canReadCatalog);
  const [editor, setEditor] = useState<{
    action: LoanItemAction;
    item?: LoanItemView;
  } | null>(null);
  const [history, setHistory] = useState(false);
  const [notice, setNotice] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const active = data.items.filter((item) => !item.voided_at);
  const editable = loan.status === "draft" && !loan.voided_at;
  const candidates = data.catalog.items.filter(
    (item) =>
      item.is_active && !active.some((link) => link.item_id === item.id),
  );
  const readiness = loanReadiness(loan, data.items);
  const title = (item: LoanItemView) =>
    data.catalog.items.find((option) => option.id === item.item_id)?.title ??
    "Item vinculado (consulta indisponível)";
  const nextAction =
    loan.status === "draft"
      ? "approve"
      : loan.status === "approved"
        ? "activate"
        : loan.status === "active"
          ? "close"
          : null;
  const ready =
    nextAction === "close"
      ? readiness.canClose
      : readiness.hasItems && readiness.hasDates;

  function edit(action: LoanItemAction, item?: LoanItemView) {
    setNotice("");
    setEditor({ action, item });
    onEditingChange(true);
  }

  function back(saved = false) {
    setEditor(null);
    onEditingChange(false);
    if (saved) setNotice("Operação registrada. Os itens foram atualizados.");
    data.reload();
    requestAnimationFrame(() => heading.current?.focus());
  }

  return (
    <section
      className={styles.entryItemsPanel}
      aria-labelledby="loan-items-title"
    >
      <div className={styles.entryDetailsToolbar}>
        <h3 id="loan-items-title" ref={heading} tabIndex={-1}>
          Itens do empréstimo
        </h3>
        {canRead && !editor && (
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={busy || data.loading}
            onClick={() => {
              data.reload();
              onRefresh();
            }}
          >
            Atualizar consulta
          </button>
        )}
      </div>
      {!canRead ? (
        <p>Você não tem permissão para consultar os itens deste empréstimo.</p>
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
            {active.filter((item) => item.status === "returned").length}{" "}
            devolvidos ·{" "}
            {active.filter((item) => item.status === "cancelled").length}{" "}
            cancelados
          </p>
          {notice && (
            <p className={styles.successNotice} role="status">
              {notice}
            </p>
          )}
          {data.catalog.error && <p role="alert">{data.catalog.error}</p>}
          {editor ? (
            <LoanItemForm
              key={`${editor.action}:${editor.item?.id ?? "new"}`}
              loan={loan}
              action={editor.action}
              item={editor.item}
              title={editor.item ? title(editor.item) : ""}
              options={candidates}
              features={features}
              onBusyChange={onBusyChange}
              onCancel={() => back()}
              onSaved={() => back(true)}
            />
          ) : (
            <>
              {editable && features.includes("create:loan_items") && (
                <div>
                  <button
                    type="button"
                    className={styles.primaryButton}
                    disabled={busy || !canReadCatalog || !data.catalog.ready}
                    onClick={() => edit("create")}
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
                  Nenhum item vinculado. Selecione os itens que participarão
                  deste empréstimo.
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
                    const actions = availableLoanItemActions(
                      loan,
                      item,
                      features,
                    );
                    return (
                      <li key={item.id} className={styles.entryItemCard}>
                        <div className={styles.entryDetailsToolbar}>
                          <h4>{title(item)}</h4>
                          <span className={styles.entryStatus}>
                            {item.voided_at
                              ? "Vínculo invalidado"
                              : loanItemStatusLabels[item.status]}
                          </span>
                        </div>
                        {catalog && <p>{catalog.record_code}</p>}
                        {!item.voided_at && (
                          <p>
                            {item.status === "planned"
                              ? "Aguardando expedição."
                              : item.status === "dispatched"
                                ? `Expedido em ${formatEntryDate(item.dispatched_at)}. Aguardando recebimento pelo tomador.`
                                : item.status === "received"
                                  ? `Recebido em ${formatEntryDate(item.received_at)}. Aguardando devolução ao cedente.`
                                  : item.status === "returned"
                                    ? `Devolução concluída em ${formatEntryDate(item.returned_at)}.`
                                    : `Justificativa: ${item.cancellation_reason}`}
                          </p>
                        )}
                        {canReadCatalog &&
                          features.includes("read:item_movements") && (
                            <p>
                              <Link
                                className={styles.editLink}
                                href={withAdminReturn(
                                  `/admin/pecas/${item.item_id}#vinculos`,
                                  router.asPath,
                                )}
                              >
                                Consultar localização e movimentações
                              </Link>
                              <br />
                              Acompanhe ou registre a movimentação física na
                              ficha do item, conforme suas permissões.
                            </p>
                          )}
                        <details>
                          <summary>Condições e histórico do item</summary>
                          <dl>
                            <dt>Valor acordado</dt>
                            <dd>
                              {formatLoanValue(
                                item.agreed_value,
                                item.currency,
                              )}
                            </dd>
                            <dt>Condições específicas</dt>
                            <dd>
                              {item.special_conditions || "Não informadas"}
                            </dd>
                            <dt>Expedição</dt>
                            <dd>{formatEntryDate(item.dispatched_at)}</dd>
                            <dt>Recebimento pelo tomador</dt>
                            <dd>{formatEntryDate(item.received_at)}</dd>
                            <dt>Devolução ao cedente</dt>
                            <dd>{formatEntryDate(item.returned_at)}</dd>
                            {item.cancelled_at && (
                              <>
                                <dt>Cancelado em</dt>
                                <dd>{formatEntryDate(item.cancelled_at)}</dd>
                                <dt>Justificativa</dt>
                                <dd>{item.cancellation_reason}</dd>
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
                          </dl>
                          <AuditHistoryLink
                            entity="loan_items"
                            id={item.id}
                            allowed={features.includes("read:audit_events")}
                          />
                        </details>
                        {!!actions.length && (
                          <div className={styles.entryItemActions}>
                            {actions.map((action) => (
                              <button
                                key={action}
                                type="button"
                                className={
                                  action === "cancel" || action === "void"
                                    ? styles.deleteLink
                                    : action === "update"
                                      ? styles.secondaryButton
                                      : styles.primaryButton
                                }
                                disabled={busy}
                                onClick={() => edit(action, item)}
                              >
                                {action === "update"
                                  ? "Editar condições"
                                  : loanItemActionLabels[action]}
                              </button>
                            ))}
                          </div>
                        )}
                      </li>
                    );
                  })}
              </ul>
              {!loan.voided_at && nextAction && (
                <div className={styles.entryItemClosure}>
                  <h4>
                    {nextAction === "approve"
                      ? "Preparar para aprovação"
                      : nextAction === "activate"
                        ? "Pronto para iniciar?"
                        : "Concluir o empréstimo"}
                  </h4>
                  {nextAction !== "close" ? (
                    <>
                      <ul className={styles.loanChecklist}>
                        <li>
                          {readiness.hasItems ? "✓" : "Pendente:"} ao menos um
                          item participante
                        </li>
                        <li>
                          {readiness.hasDates ? "✓" : "Pendente:"} datas de
                          início e devolução
                        </li>
                        <li>
                          Termo de empréstimo (opcional):{" "}
                          {readiness.hasAgreement
                            ? "vinculado"
                            : "não informado"}
                        </li>
                        <li>
                          Seguro (opcional):{" "}
                          {readiness.hasInsurance
                            ? "vinculado"
                            : "não informado"}
                        </li>
                      </ul>
                      <p>
                        {nextAction === "approve"
                          ? "Confira os dados e as condições dos itens. Após a aprovação, o rascunho e os vínculos não poderão ser editados. Complete as datas em Editar rascunho. Termo e seguro são opcionais."
                          : "A ativação permite registrar expedição, recebimento e devolução de cada item. Ela não registra essas etapas automaticamente."}
                      </p>
                    </>
                  ) : (
                    <p>
                      {ready
                        ? "Todos os itens foram devolvidos ou cancelados. O empréstimo pode ser encerrado."
                        : "Registre as devoluções por item. O encerramento ficará disponível quando todos estiverem devolvidos ou cancelados."}
                    </p>
                  )}
                  {features.includes(`${nextAction}:loans`) && (
                    <button
                      type="button"
                      className={styles.primaryButton}
                      disabled={busy || !ready}
                      onClick={() => onAction(nextAction)}
                    >
                      {loanActionLabels[nextAction]}
                    </button>
                  )}
                  {readiness.canCancel && features.includes("cancel:loans") && (
                    <button
                      type="button"
                      className={styles.deleteLink}
                      disabled={busy}
                      onClick={() => onAction("cancel")}
                    >
                      Cancelar empréstimo
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
