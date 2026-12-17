import { recordSearchTerms } from "lib/admin/option-search";
import { useState, type ComponentProps } from "react";
import EntryItemPicker from "./entry-item-picker";
import EntryForItemCreateDialog from "./entry-for-item-create-dialog";
import styles from "styles/admin.module.css";

type Props = Omit<ComponentProps<typeof EntryItemPicker>, "onCreate"> & {
  itemId: string;
  features: string[];
  ready: boolean;
  onTouched?: () => void;
};
export default function AcquisitionEntryPicker({
  itemId,
  features,
  ready,
  onTouched,
  options,
  disabled,
  onChange,
  ...props
}: Props) {
  const [creating, setCreating] = useState<string | null>(null);
  const [created, setCreated] = useState<
    { id: string; label: string; entryId: string }[]
  >([]);
  const canCreate =
    features.includes("create:entry_records") &&
    features.includes("create:entry_items");
  const current = created.find((record) => record.id === props.value);
  return (
    <>
      <EntryItemPicker
        {...props}
        options={[
          ...options,
          ...created.filter(
            (record) => !options.some((option) => option.id === record.id),
          ),
        ]}
        disabled={
          disabled || !itemId || (!ready && !canCreate && !created.length)
        }
        onChange={(value) => {
          onTouched?.();
          onChange(value);
        }}
        onCreate={canCreate ? setCreating : undefined}
        createLabel="Cadastrar entrada e vincular este item"
      />
      {current && (
        <div className={styles.asideNote} role="status">
          <p>
            Entrada cadastrada como rascunho. Confirme o recebimento antes de
            aprovar a aquisição.{" "}
            <a
              href={`/admin/entradas?consulta=${encodeURIComponent(current.entryId)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Consultar entrada em outra aba
            </a>
          </p>
        </div>
      )}
      {creating !== null && (
        <EntryForItemCreateDialog
          itemId={itemId}
          features={features}
          initialTitle={creating}
          onClose={() => setCreating(null)}
          onSaved={(link, entry) => {
            setCreated((records) => [
              ...records,
              {
                id: link.id,
                searchTerms: [
                  ...recordSearchTerms(link),
                  ...recordSearchTerms(entry),
                ],
                label: `${entry.entry_number} · ${entry.title} · Rascunho`,
                entryId: entry.id,
              },
            ]);
            onTouched?.();
            onChange(link.id);
            setCreating(null);
          }}
        />
      )}
    </>
  );
}
