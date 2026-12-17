import { recordSearchTerms } from "lib/admin/option-search";
import { useState, type ComponentProps } from "react";
import EntryItemPicker from "./entry-item-picker";
import { useAdminFeatures } from "./admin-features";
import RelatedRecordCreateDialog, {
  relatedLabel,
  relatedLabels,
  type RelatedRecord,
  type RelatedResource,
} from "./related-record-create-dialog";

type Props = Omit<ComponentProps<typeof EntryItemPicker>, "onCreate"> & {
  resource: RelatedResource;
  features?: string[];
  ready?: boolean;
  onCreated?: (record: RelatedRecord) => void;
  onTouched?: () => void;
};

export default function RelationshipPicker({
  resource,
  features: suppliedFeatures,
  ready = true,
  disabled,
  options,
  onChange,
  onCreated,
  onTouched,
  ...props
}: Props) {
  const contextFeatures = useAdminFeatures();
  const features = suppliedFeatures ?? contextFeatures;
  const [creating, setCreating] = useState<string | null>(null);
  const [created, setCreated] = useState<RelatedRecord[]>([]);
  const canCreate = features.includes(`create:${resource}`);
  const merged = [
    ...options,
    ...created
      .filter((record) => !options.some((option) => option.id === record.id))
      .map((record) => ({
        id: record.id,
        searchTerms: recordSearchTerms(record),
        label: relatedLabel(record),
      })),
  ];
  return (
    <>
      <EntryItemPicker
        {...props}
        searchItemIdentifiers={
          resource === "collection_items" &&
          features.includes("read:item_identifiers")
        }
        options={merged}
        disabled={disabled || (!ready && !canCreate && !created.length)}
        onChange={(value) => {
          onTouched?.();
          onChange(value);
        }}
        onCreate={canCreate ? setCreating : undefined}
        createLabel={`Cadastrar ${relatedLabels[resource]}`}
      />
      {creating !== null && (
        <RelatedRecordCreateDialog
          resource={resource}
          initialName={creating}
          features={features}
          onClose={() => setCreating(null)}
          onSaved={(record) => {
            setCreated((current) => [...current, record]);
            onCreated?.(record);
            onTouched?.();
            onChange(record.id);
            setCreating(null);
          }}
        />
      )}
    </>
  );
}
