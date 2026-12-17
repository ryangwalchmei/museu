import { recordSearchTerms } from "lib/admin/option-search";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import { entryResponseError, receiptLocalValue } from "lib/admin/entry-records";
import {
  loanItemActionLabels,
  isLoanItem,
  type LoanItemView,
  type LoanItemAction,
  type LoanItemOption,
} from "lib/admin/loan-items";
import type { LoanView } from "lib/admin/loans";
import EntryItemPicker from "./entry-item-picker";
import CollectionItemCreateDialog from "./collection-item-create-dialog";
import styles from "styles/admin.module.css";

export default function LoanItemForm({
  loan,
  action,
  item,
  title,
  options,
  features,
  onCancel,
  onSaved,
  onBusyChange,
}: {
  loan: LoanView;
  action: LoanItemAction;
  item?: LoanItemView;
  title: string;
  options: LoanItemOption[];
  features: string[];
  onCancel: () => void;
  onSaved: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const router = useRouter();
  const [itemId, setItemId] = useState(item?.item_id ?? "");
  const [created, setCreated] = useState<LoanItemOption[]>([]);
  const [createTitle, setCreateTitle] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const editing = action === "create" || action === "update";
  const destructive = action === "void" || action === "cancel";
  const dateLabel =
    action === "dispatch"
      ? "Data e hora da expedição"
      : action === "receive"
        ? "Data e hora do recebimento"
        : "Data e hora da devolução";
  const eventDescription =
    action === "dispatch"
      ? loan.direction === "incoming"
        ? "Confirme a saída do item do cedente em direção ao Museu Flora."
        : "Confirme a saída do item do Museu Flora em direção ao tomador."
      : action === "receive"
        ? loan.direction === "incoming"
          ? "Confirme que o Museu Flora recebeu o item."
          : "Confirme que a outra instituição ou pessoa recebeu o item emprestado."
        : loan.direction === "incoming"
          ? "Confirme que o item retornou ao cedente. Registre apenas uma devolução efetivamente concluída."
          : "Confirme que o item retornou ao Museu Flora. Registre apenas uma devolução efetivamente concluída.";

  useEffect(() => {
    heading.current?.focus();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    const data = new FormData(event.currentTarget);
    const input: Record<string, unknown> = {};
    setError("");
    if (action === "create" && !itemId) {
      setError("Selecione um item nas sugestões.");
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    if (editing) {
      const value = String(data.get("agreed_value") ?? "")
        .trim()
        .replace(",", ".");
      const currency = String(data.get("currency") ?? "")
        .trim()
        .toUpperCase();
      if (
        !!value !== !!currency ||
        (value && !/^(0|[1-9]\d{0,15})(\.\d{1,2})?$/.test(value)) ||
        (currency && !/^[A-Z]{3}$/.test(currency))
      ) {
        setError(
          "Informe valor e moeda juntos. Use até duas casas decimais, sem separador de milhares, e três letras para a moeda (ex.: BRL).",
        );
        requestAnimationFrame(() => errorRef.current?.focus());
        return;
      }
      input.agreed_value = value || null;
      input.currency = currency || null;
      input.special_conditions =
        String(data.get("special_conditions") ?? "").trim() || null;
      if (action === "create") {
        input.loan_id = loan.id;
        input.item_id = itemId;
      }
    } else if (destructive) {
      input.reason = String(data.get("reason") ?? "").trim();
      if (!input.reason) {
        setError("Informe a justificativa da operação.");
        requestAnimationFrame(() => errorRef.current?.focus());
        return;
      }
    } else {
      const local = String(data.get("occurred_at") ?? "");
      const date = new Date(
        `${local.length === 16 ? `${local}:00` : local}-03:00`,
      );
      const preceding =
        action === "receive"
          ? item?.dispatched_at
          : action === "return"
            ? item?.received_at
            : null;
      if (
        !Number.isFinite(date.getTime()) ||
        date.getTime() > Date.now() ||
        (preceding && date.getTime() < Date.parse(preceding))
      ) {
        setError(
          "Informe uma data válida, não futura e posterior ou igual à etapa anterior.",
        );
        requestAnimationFrame(() => errorRef.current?.focus());
        return;
      }
      const field =
        action === "dispatch"
          ? "dispatched_at"
          : action === "receive"
            ? "received_at"
            : "returned_at";
      input[field] = date.toISOString();
    }
    lock.current = true;
    setSaving(true);
    onBusyChange(true);
    let sent = false;
    try {
      await verifyAdminSession(
        AbortSignal.timeout(15000),
        `${action}:loan_items`,
      );
      const path =
        action === "create"
          ? "/api/v1/loan_items"
          : `/api/v1/loan_items/${encodeURIComponent(item!.id)}${action === "update" ? "" : `/${action}`}`;
      sent = true;
      const response = await fetch(path, {
        method: action === "update" ? "PATCH" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw await entryResponseError(response);
      if (!isLoanItem(await response.json())) throw new Error();
      onSaved();
    } catch (failure) {
      if (failure instanceof AdminRequestError && failure.status === 401) {
        void router.replace("/auth/login");
        return;
      }
      if (sent && !(failure instanceof AdminRequestError)) {
        setUncertain(true);
        setError(
          "Não foi possível confirmar o resultado. Volte aos itens e atualize a consulta antes de repetir a operação.",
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
      onBusyChange(false);
    }
  }

  return (
    <>
      <form
        className={styles.entryItemEditor}
        onSubmit={submit}
        aria-busy={saving}
      >
        <h4 ref={heading} tabIndex={-1}>
          {loanItemActionLabels[action]}
          {item ? ` · ${title}` : ""}
        </h4>
        {notice && <p role="status">{notice}</p>}
        {error && (
          <p
            ref={errorRef}
            tabIndex={-1}
            role="alert"
            className={styles.fieldError}
          >
            {error}
          </p>
        )}
        <fieldset
          className={styles.entryItemFields}
          disabled={saving || uncertain}
        >
          {action === "create" && (
            <EntryItemPicker
              searchItemIdentifiers={features.includes("read:item_identifiers")}
              name="loan-catalog-item"
              label="Item do acervo *"
              hint="Pesquise pelo título ou código. Se necessário, cadastre um novo item sem sair do empréstimo."
              value={itemId}
              options={[...options, ...created].map((option) => ({
                id: option.id,
                searchTerms: recordSearchTerms(option),
                label: `${option.title} · ${option.record_code}`,
              }))}
              disabled={saving || uncertain}
              onChange={setItemId}
              onCreate={
                features.includes("create:collection_items")
                  ? setCreateTitle
                  : undefined
              }
            />
          )}
          {editing ? (
            <>
              <div className={styles.entryFields}>
                <div className={styles.field}>
                  <label htmlFor="loan-item-value">Valor acordado</label>
                  <input
                    id="loan-item-value"
                    name="agreed_value"
                    inputMode="decimal"
                    placeholder="Ex.: 1500,00"
                    maxLength={19}
                    defaultValue={item?.agreed_value?.replace(".", ",") ?? ""}
                    aria-describedby="loan-value-hint"
                  />
                </div>
                <div className={styles.field}>
                  <label htmlFor="loan-item-currency">Moeda</label>
                  <input
                    id="loan-item-currency"
                    name="currency"
                    placeholder="Ex.: BRL"
                    maxLength={3}
                    defaultValue={item?.currency ?? ""}
                    autoCapitalize="characters"
                    aria-describedby="loan-value-hint"
                  />
                </div>
              </div>
              <p id="loan-value-hint">
                Opcional. Preencha valor e moeda juntos, conforme o acordo. Use
                BRL para reais; não use separador de milhares.
              </p>
              <div className={styles.field}>
                <label htmlFor="loan-item-conditions">
                  Condições específicas do item
                </label>
                <textarea
                  id="loan-item-conditions"
                  name="special_conditions"
                  rows={3}
                  maxLength={10000}
                  defaultValue={item?.special_conditions ?? ""}
                  placeholder="Embalagem, transporte ou cuidados previstos no acordo…"
                />
              </div>
            </>
          ) : destructive ? (
            <div className={styles.field}>
              <p>
                {action === "void"
                  ? "Use para corrigir um vínculo cadastrado por engano. Ele ficará no histórico e o item do acervo será preservado."
                  : "Use quando este item não participará do empréstimo. O cancelamento só é permitido antes da expedição e ficará no histórico."}
              </p>
              <label htmlFor="loan-item-reason">Justificativa *</label>
              <textarea
                id="loan-item-reason"
                name="reason"
                rows={3}
                required
                maxLength={2000}
              />
            </div>
          ) : (
            <div className={styles.field}>
              <p>{eventDescription}</p>
              <label htmlFor="loan-item-date">{dateLabel} *</label>
              <input
                id="loan-item-date"
                name="occurred_at"
                type="datetime-local"
                step={1}
                required
                defaultValue={`${receiptLocalValue()}:${String(new Date().getSeconds()).padStart(2, "0")}`}
                aria-describedby="loan-time-hint"
              />
              <p id="loan-time-hint">
                Horário de Fortaleza (UTC−3). O registro não pode ser futuro nem
                anterior à etapa precedente. A localização física do item é
                atualizada no módulo de movimentações.
              </p>
            </div>
          )}
        </fieldset>
        <div className={styles.entryItemActions}>
          <button
            type="button"
            className={styles.secondaryButton}
            disabled={saving}
            onClick={onCancel}
          >
            Voltar aos itens
          </button>
          <button
            type="submit"
            className={destructive ? styles.dangerButton : styles.primaryButton}
            disabled={saving || uncertain}
          >
            {saving ? "Salvando…" : loanItemActionLabels[action]}
          </button>
        </div>
      </form>
      {createTitle !== null && (
        <CollectionItemCreateDialog
          contextLabel="operação de empréstimo"
          initialTitle={createTitle}
          onClose={() => setCreateTitle(null)}
          onSaved={(saved) => {
            setCreated((current) => [...current, saved]);
            setItemId(saved.id);
            setCreateTitle(null);
            setNotice(
              "Item cadastrado e selecionado. Salve o vínculo para adicioná-lo ao empréstimo.",
            );
          }}
        />
      )}
    </>
  );
}
