import { recordSearchTerms } from "lib/admin/option-search";
import AcquisitionEntryPicker from "./acquisition-entry-picker";
import { useEffect, useRef, useState } from "react";
import type { AcquisitionItemOption } from "lib/admin/acquisition-items";
import useAcquisitionEntryOptions from "hooks/use-acquisition-entry-options";
import EntryItemPicker from "./entry-item-picker";
import AdminIcon from "./icons";
import styles from "styles/admin.module.css";
import ui from "styles/acquisition-create.module.css";

export type DraftAcquisitionItem = {
  item: AcquisitionItemOption;
  entry_item_id: string;
  accessioned_on: string;
  notes: string;
};

export default function AcquisitionDraftItems({
  items,
  createdItems,
  onChange,
  features,
  disabled,
  onCreate,
}: {
  items: DraftAcquisitionItem[];
  createdItems: AcquisitionItemOption[];
  onChange: (items: DraftAcquisitionItem[]) => void;
  features: string[];
  disabled: boolean;
  onCreate: (title: string) => void;
}) {
  const [catalog, setCatalog] = useState<AcquisitionItemOption[]>([]);
  const [completedVersion, setCompletedVersion] = useState(-1);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const picker = useRef<HTMLDivElement>(null);
  const canLink = features.includes("create:acquisition_items");
  const canRead = features.includes("read:collection_items");
  const canCreate = features.includes("create:collection_items");
  const available = [
    ...new Map(
      [...catalog, ...createdItems].map((item) => [item.id, item]),
    ).values(),
  ];
  const loading = canLink && canRead && completedVersion !== version;
  useEffect(() => {
    if (!canLink || !canRead) return;
    const controller = new AbortController();
    async function load() {
      const response = await fetch(
        "/api/v1/collection_items?include_inactive=true",
        {
          credentials: "same-origin",
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        },
      );
      if (!response.ok) throw new Error();
      const data: unknown = await response.json();
      if (
        !Array.isArray(data) ||
        !data.every(
          (item) =>
            item &&
            typeof item.id === "string" &&
            typeof item.title === "string" &&
            typeof item.record_code === "string" &&
            typeof item.is_active === "boolean" &&
            typeof item.accession_status === "string",
        )
      )
        throw new Error();
      if (!controller.signal.aborted)
        setCatalog(
          data.filter(
            (item) =>
              item.is_active && item.accession_status === "not_accessioned",
          ),
        );
    }
    void load()
      .catch(() => {
        if (!controller.signal.aborted)
          setError(
            "Não foi possível consultar o catálogo. Os itens selecionados foram mantidos.",
          );
      })
      .finally(() => {
        if (!controller.signal.aborted) setCompletedVersion(version);
      });
    return () => controller.abort();
  }, [canLink, canRead, version]);

  return (
    <fieldset className={ui.section} id="acquisition-items" tabIndex={-1}>
      <legend>
        <span className={ui.sectionNumber}>02</span>Itens da aquisição
      </legend>
      <p className={ui.sectionDescription}>
        Selecione os itens que fazem parte deste registro. Os vínculos serão
        salvos junto com o rascunho.
      </p>
      {!canLink ? (
        <p className={ui.wide}>
          Você pode salvar a aquisição, mas não tem permissão para vincular
          itens.
        </p>
      ) : (
        <>
          <div
            className={ui.eligibilityNotice}
            role="note"
            aria-labelledby="acquisition-items-rule"
          >
            <AdminIcon name="info" />
            <div>
              <strong id="acquisition-items-rule">
                Somente itens ativos e ainda não incorporados
              </strong>
              <p>
                Itens já incorporados não aparecem na seleção. O status
                “Rascunho” ou “Publicado” se refere à publicação e não altera
                essa regra.
              </p>
            </div>
          </div>
          <div className={ui.wide} ref={picker}>
            <EntryItemPicker
              searchItemIdentifiers={features.includes("read:item_identifiers")}
              name="acquisition-draft-item"
              label="Adicionar item do acervo"
              hint={
                canRead
                  ? "Pesquise por título ou código para adicionar um item."
                  : "Você não tem permissão para consultar o catálogo."
              }
              value=""
              options={available
                .filter(
                  (option) => !items.some((row) => row.item.id === option.id),
                )
                .map((option) => ({
                  id: option.id,
                  searchTerms: recordSearchTerms(option),
                  label: `${option.title} · ${option.record_code}`,
                }))}
              disabled={
                disabled ||
                items.length >= 100 ||
                (!canRead && !canCreate) ||
                (loading && !canCreate)
              }
              onChange={(id) => {
                const item = available.find((option) => option.id === id);
                if (item && !items.some((row) => row.item.id === id))
                  onChange([
                    ...items,
                    { item, entry_item_id: "", accessioned_on: "", notes: "" },
                  ]);
              }}
              onCreate={canCreate ? onCreate : undefined}
              emptyMessage={
                loading
                  ? "Carregando catálogo…"
                  : "Nenhum outro item disponível para esta pesquisa."
              }
            />
            {loading && <p role="status">Carregando catálogo…</p>}
            {error && (
              <div role="alert">
                <p>{error}</p>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={disabled || loading}
                  onClick={() => {
                    setError("");
                    setVersion((value) => value + 1);
                  }}
                >
                  Tentar carregar catálogo novamente
                </button>
              </div>
            )}
            {canCreate && (
              <p>
                Itens cadastrados aqui permanecem no catálogo mesmo se você não
                salvar a aquisição.
              </p>
            )}
          </div>
          <div className={ui.draftItems}>
            <p role="status" className={ui.itemCount}>
              {items.length
                ? `${items.length} ${items.length === 1 ? "item selecionado" : "itens selecionados"}`
                : "Nenhum item selecionado. Você também pode salvar o rascunho e adicionar os itens depois."}
              {items.length >= 100 &&
                " Limite de 100 itens por cadastro atingido."}
            </p>
            {items.map((row, index) => (
              <DraftItem
                key={row.item.id}
                row={row}
                features={features}
                disabled={disabled}
                onChange={(updated) =>
                  onChange(
                    items.map((current, i) =>
                      i === index ? updated : current,
                    ),
                  )
                }
                onRemove={() => {
                  onChange(items.filter((_, i) => i !== index));
                  picker.current
                    ?.querySelector<HTMLInputElement>('[role="combobox"]')
                    ?.focus();
                }}
              />
            ))}
          </div>
        </>
      )}
    </fieldset>
  );
}

function DraftItem({
  row,
  features,
  disabled,
  onChange,
  onRemove,
}: {
  row: DraftAcquisitionItem;
  features: string[];
  disabled: boolean;
  onChange: (row: DraftAcquisitionItem) => void;
  onRemove: () => void;
}) {
  const entries = useAcquisitionEntryOptions(
    row.item.id,
    features.includes("read:entry_items"),
    features.includes("read:entry_records"),
  );
  return (
    <article className={ui.draftItem} aria-label={row.item.title}>
      <div className={ui.draftItemHeading}>
        <div>
          <h3>{row.item.title}</h3>
          <p>{row.item.record_code}</p>
        </div>
        <button
          type="button"
          className={styles.secondaryButton}
          disabled={disabled}
          aria-label={`Remover ${row.item.title} da aquisição`}
          onClick={onRemove}
        >
          Remover
        </button>
      </div>
      <details>
        <summary>
          Entrada, data e observações <span>Opcional</span>
        </summary>
        <div className={ui.draftItemFields}>
          <div className={ui.wide}>
            <AcquisitionEntryPicker
              key={row.item.id}
              itemId={row.item.id}
              features={features}
              ready={entries.ready}
              name={`draft-entry-${row.item.id}`}
              label="Vínculo de entrada"
              hint={
                features.includes("read:entry_items")
                  ? "Selecione o recebimento correspondente a este item. A entrada deve estar recebida antes da aprovação."
                  : "Você não tem permissão para consultar vínculos de entrada. Este campo é opcional."
              }
              value={row.entry_item_id}
              options={entries.items.map((item) => ({
                id: item.id,
                searchTerms: recordSearchTerms(item),
                label: item.label,
              }))}
              disabled={disabled}
              onChange={(id) => onChange({ ...row, entry_item_id: id })}
            />
            {entries.error && <p role="alert">{entries.error}</p>}
          </div>
          <div className={styles.field}>
            <label htmlFor={`draft-date-${row.item.id}`}>
              Data de incorporação
            </label>
            <input
              id={`draft-date-${row.item.id}`}
              type="date"
              value={row.accessioned_on}
              disabled={disabled}
              onChange={(event) =>
                onChange({ ...row, accessioned_on: event.target.value })
              }
            />
            <p>Deixe em branco se a data for desconhecida.</p>
          </div>
          <div className={styles.field}>
            <label htmlFor={`draft-notes-${row.item.id}`}>
              Observações do vínculo
            </label>
            <textarea
              id={`draft-notes-${row.item.id}`}
              rows={2}
              maxLength={10000}
              value={row.notes}
              disabled={disabled}
              onChange={(event) =>
                onChange({ ...row, notes: event.target.value })
              }
            />
          </div>
        </div>
      </details>
    </article>
  );
}
