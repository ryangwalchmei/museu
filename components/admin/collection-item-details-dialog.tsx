import { useRouter } from "next/router";
import { withAdminReturn } from "lib/admin/navigation";
import Link from "next/link";
import { useRef } from "react";
import type { CollectionItemRecord } from "lib/admin/types";
import AdminDialog from "./admin-dialog";
import AdminIcon from "./icons";
import ItemMediaGallery from "./item-media-gallery";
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
  const router = useRouter();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const collections = useCollections(
    !!item.collection_id && features.includes("read:collections"),
  );
  const categories = useCategories(
    !!item.category_id && features.includes("read:categories"),
  );
  const parent = items.find((option) => option.id === item.parent_item_id);
  const fields = [
    ["Nome do objeto", item.object_name],
    [
      "Coleção",
      item.collection_id
        ? collections.collections.find((row) => row.id === item.collection_id)
            ?.name || "Vinculada · consulta indisponível"
        : null,
    ],
    [
      "Categoria",
      item.category_id
        ? categories.categories.find((row) => row.id === item.category_id)
            ?.name || "Vinculada · consulta indisponível"
        : null,
    ],
    [
      "Produção",
      item.production_date_description ||
        [item.production_start_year, item.production_end_year]
          .filter((year) => year !== null && year !== undefined)
          .join(" – ") ||
        null,
    ],
    ["Local de produção", item.production_place],
    [
      "Item superior",
      parent
        ? parent.title
        : item.parent_item_id
          ? "Item vinculado indisponível"
          : null,
    ],
  ];

  return (
    <AdminDialog
      titleId="item-details-title"
      initialFocus={headingRef}
      busy={false}
      onClose={onClose}
      className={styles.itemDrawer}
    >
      <header className={styles.itemDrawerHeader}>
        <div>
          <p className={styles.eyebrow}>{item.record_code}</p>
          <h2 id="item-details-title" ref={headingRef} tabIndex={-1}>
            {item.title}
          </h2>
          <CollectionItemStatus item={item} />
        </div>
        <button
          type="button"
          onClick={onClose}
          className={styles.iconButton}
          aria-label="Fechar consulta do item"
        >
          <AdminIcon name="close" />
        </button>
      </header>
      <div className={styles.itemDrawerBody}>
        <ItemMediaGallery key={item.id} itemId={item.id} features={features} />
        <section aria-label="Resumo do item">
          <h3>Sobre o item</h3>
          <dl className={styles.itemSummary}>
            {fields.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value || "Não informado"}</dd>
              </div>
            ))}
          </dl>
          {item.description && (
            <p className={styles.itemSummaryDescription}>{item.description}</p>
          )}
        </section>
      </div>
      <footer className={styles.itemDrawerFooter}>
        <Link
          href={withAdminReturn(`/admin/pecas/${item.id}`, router.asPath)}
          className={styles.primaryButton}
        >
          Abrir ficha completa <AdminIcon name="arrow" />
        </Link>
        {features.includes("update:collection_items") && (
          <Link
            href={withAdminReturn(
              `/admin/pecas/${item.id}/editar`,
              router.asPath,
            )}
            className={styles.secondaryButton}
          >
            Editar item
          </Link>
        )}
      </footer>
    </AdminDialog>
  );
}
