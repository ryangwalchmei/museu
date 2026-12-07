import ItemMediaPanel from "./item-media-panel";
import ItemAgentRolesPanel from "./item-agent-roles-panel";
import AuditHistoryLink from "./audit-history-link";
import ItemMovementsPanel from "./item-movements-panel";
import ItemIdentifiersPanel from "./item-identifiers-panel";
import Link from "next/link";
import { useRef, useState } from "react";
import type { CollectionItemRecord } from "lib/admin/types";
import { accessionLabels, cataloguingLabels } from "lib/admin/collection-items";
import { formatCollectionDate } from "lib/admin/client";
import AdminDialog from "./admin-dialog";
import { CollectionItemStatus } from "./collection-item-ui";
import useCollections from "hooks/use-collections";
import useCategories from "hooks/use-categories";
import styles from "styles/admin.module.css";

export default function CollectionItemDetailsDialog({
  item,
  items,
  features,
  onClose,
}: {
  item: CollectionItemRecord;
  items: CollectionItemRecord[];
  features: string[];
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const collections = useCollections(
    !!item.collection_id && features.includes("read:collections"),
  );
  const categories = useCategories(
    !!item.category_id && features.includes("read:categories"),
  );
  const parent = items.find((option) => option.id === item.parent_item_id);
  const fields = [
    ["Código de registro", item.record_code],
    ["Nome do objeto", item.object_name],
    [
      "Coleção",
      item.collection_id
        ? collections.collections.find(
            (option) => option.id === item.collection_id,
          )?.name || "Vinculada · consulta indisponível"
        : null,
    ],
    [
      "Categoria",
      item.category_id
        ? categories.categories.find((option) => option.id === item.category_id)
            ?.name || "Vinculada · consulta indisponível"
        : null,
    ],
    [
      "Item superior",
      parent
        ? `${parent.record_code} — ${parent.title}`
        : item.parent_item_id
          ? "Item vinculado indisponível"
          : "Item independente",
    ],
    ["Descrição", item.description],
    ["Contexto histórico", item.historical_context],
    ["Procedência", item.provenance_summary],
    ["Ano inicial de produção", item.production_start_year],
    ["Ano final de produção", item.production_end_year],
    ["Descrição da data", item.production_date_description],
    ["Local de produção", item.production_place],
    ["Inscrições", item.inscriptions],
    ["Catalogação", cataloguingLabels[item.cataloguing_status]],
    ["Incorporação", accessionLabels[item.accession_status]],
    ["Notas internas", item.internal_notes],
    [
      "Publicada em",
      item.published_at ? formatCollectionDate(item.published_at) : null,
    ],
    ["Cadastrada em", formatCollectionDate(item.created_at)],
    ["Atualizada em", formatCollectionDate(item.updated_at)],
  ];

  return (
    <AdminDialog
      titleId="item-details-title"
      initialFocus={headingRef}
      busy={busy}
      onClose={onClose}
      className={styles.entryDialog}
    >
      <div className={styles.deleteDialogBody}>
        <h2 id="item-details-title" ref={headingRef} tabIndex={-1}>
          {item.title}
        </h2>
        <CollectionItemStatus item={item} />
        <AuditHistoryLink
          entity="collection_items"
          id={item.id}
          allowed={features.includes("read:audit_events")}
        />
        <ItemMediaPanel
          key={`media:${item.id}`}
          item={item}
          features={features}
          busy={busy}
          onBusyChange={setBusy}
        />
        <ItemMovementsPanel
          key={`movements:${item.id}`}
          itemId={item.id}
          active={item.is_active}
          features={features}
          busy={busy}
          onBusyChange={setBusy}
        />
        <dl className={styles.itemDetails}>
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value ?? "Não informado"}</dd>
            </div>
          ))}
        </dl>
        <ItemAgentRolesPanel
          key={`participations:${item.id}`}
          itemId={item.id}
          features={features}
          busy={busy}
          onBusyChange={setBusy}
        />
        <ItemIdentifiersPanel
          key={item.id}
          itemId={item.id}
          features={features}
          summary
        />
      </div>
      <div className={styles.deleteDialogFooter}>
        {features.includes("update:collection_items") && (
          <Link
            href={`/admin/pecas/${item.id}/editar`}
            className={styles.primaryButton}
            aria-disabled={busy}
            onClick={(event) => {
              if (busy) event.preventDefault();
            }}
          >
            Editar item
          </Link>
        )}
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          className={styles.secondaryButton}
        >
          Fechar
        </button>
      </div>
    </AdminDialog>
  );
}
