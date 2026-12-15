import { withAdminReturn } from "lib/admin/navigation";
import ItemDocumentsPanel from "./item-documents-panel";
import ItemMediaGallery from "./item-media-gallery";
import { useRouter } from "next/router";
import ItemMediaPanel from "./item-media-panel";
import ItemAgentRolesPanel from "./item-agent-roles-panel";
import AuditHistoryLink from "./audit-history-link";
import ItemMovementsPanel from "./item-movements-panel";
import ItemIdentifiersPanel from "./item-identifiers-panel";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import type { CollectionItemRecord } from "lib/admin/types";
import { accessionLabels, cataloguingLabels } from "lib/admin/collection-items";
import { formatCollectionDate } from "lib/admin/client";
import { CollectionItemStatus } from "./collection-item-ui";
import useCollections from "hooks/use-collections";
import useCategories from "hooks/use-categories";
import styles from "styles/admin.module.css";
import ItemShare from "components/item-share";

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export default function CollectionItemDetails({
  item,
  items,
  features,
  shareUrl,
}: {
  item: CollectionItemRecord;
  items: Pick<CollectionItemRecord, "id" | "title" | "record_code">[];
  features: string[];
  shareUrl: string;
}) {
  const [busy, setBusy] = useState(false);
  const [galleryVersion, setGalleryVersion] = useState(0);
  const router = useRouter();
  const hash = useSyncExternalStore(
    subscribeHash,
    () => window.location.hash,
    () => "",
  );
  const activeTab =
    hash === "#midias"
      ? "midias"
      : hash === "#documentos"
        ? "documentos"
        : hash === "#vinculos"
          ? "vinculos"
          : "informacoes";
  function selectTab(tab: string) {
    if (busy) return;
    void router.replace(`${router.asPath.split("#")[0]}#${tab}`, undefined, {
      shallow: true,
      scroll: false,
    });
  }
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

  const summaryLabels = [
    "Nome do objeto",
    "Coleção",
    "Categoria",
    "Catalogação",
    "Incorporação",
  ];
  const summary = fields.filter(([label]) =>
    summaryLabels.includes(String(label)),
  );
  summary.splice(3, 0, [
    "Produção",
    item.production_date_description ||
      [item.production_start_year, item.production_end_year]
        .filter((year) => year !== null && year !== undefined)
        .join(" – ") ||
      null,
  ]);
  const tabs = [
    { id: "informacoes", label: "Informações" },
    { id: "midias", label: "Mídias" },
    { id: "documentos", label: "Documentos" },
    { id: "vinculos", label: "Histórico e vínculos" },
  ];

  return (
    <section className={styles.panel}>
      <header className={styles.itemFullHeader}>
        <div>
          <p className={styles.eyebrow}>{item.record_code}</p>
          <h1>{item.title}</h1>
          <CollectionItemStatus item={item} />
        </div>
        <div className={styles.itemHeaderActions}>
          {features.includes("read:collection_items") && (
            <ItemShare url={shareUrl} title={item.title} disabled={busy} />
          )}
          {features.includes("read:collection_items") && (
            <Link
              href={`/admin/pecas/${item.id}/etiqueta`}
              className={styles.secondaryButton}
              aria-disabled={busy}
              onClick={(event) => {
                if (busy) event.preventDefault();
              }}
            >
              Imprimir etiqueta
            </Link>
          )}
          {features.includes("update:collection_items") && (
            <Link
              href={withAdminReturn(
                `/admin/pecas/${item.id}/editar`,
                router.asPath,
              )}
              className={styles.primaryButton}
              aria-disabled={busy}
              onClick={(event) => {
                if (busy) event.preventDefault();
              }}
            >
              Editar item
            </Link>
          )}
        </div>
      </header>
      <div className={styles.itemFullHero}>
        <ItemMediaGallery
          key={`${item.id}:${galleryVersion}`}
          itemId={item.id}
          features={features}
          onAddMedia={() => {
            selectTab("midias");
            const tab = document.getElementById("tab-midias");
            tab?.focus();
            tab?.scrollIntoView({ block: "center" });
          }}
        />
        <section aria-label="Resumo do item" className={styles.itemFullSummary}>
          <h2>Sobre o item</h2>
          <dl className={styles.itemDetails}>
            {summary.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value ?? "Não informado"}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
      <div
        className={styles.itemFullTabs}
        role="tablist"
        aria-label="Detalhes do item"
        onKeyDown={(event) => {
          if (
            busy ||
            !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
          )
            return;
          event.preventDefault();
          const index = tabs.findIndex((tab) => tab.id === activeTab);
          const next =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? tabs.length - 1
                : (index +
                    (event.key === "ArrowRight" ? 1 : -1) +
                    tabs.length) %
                  tabs.length;
          selectTab(tabs[next].id);
          event.currentTarget
            .querySelectorAll<HTMLButtonElement>("button")
            [next]?.focus();
        }}
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-controls={`panel-${tab.id}`}
            aria-selected={activeTab === tab.id}
            tabIndex={activeTab === tab.id ? 0 : -1}
            disabled={busy}
            onClick={() => selectTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className={styles.itemFullContent}>
        <div
          role="tabpanel"
          id="panel-informacoes"
          aria-labelledby="tab-informacoes"
          hidden={activeTab !== "informacoes"}
          tabIndex={0}
        >
          <dl className={styles.itemDetails}>
            {fields
              .filter(
                ([label]) =>
                  !summaryLabels.includes(String(label)) &&
                  label !== "Código de registro",
              )
              .map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value ?? "Não informado"}</dd>
                </div>
              ))}
          </dl>
        </div>
        <div
          role="tabpanel"
          id="panel-midias"
          aria-labelledby="tab-midias"
          hidden={activeTab !== "midias"}
          tabIndex={0}
        >
          <ItemMediaPanel
            key={`media:${item.id}`}
            item={item}
            features={features}
            busy={busy}
            onBusyChange={setBusy}
            onChanged={() => setGalleryVersion((value) => value + 1)}
          />
          {!features.some((feature) =>
            ["read:item_media", "create:item_media"].includes(feature),
          ) && (
            <p>
              Você não tem permissão para consultar ou adicionar mídias deste
              item.
            </p>
          )}
        </div>
        <div
          role="tabpanel"
          id="panel-documentos"
          aria-labelledby="tab-documentos"
          hidden={activeTab !== "documentos"}
          tabIndex={0}
        >
          <ItemDocumentsPanel
            key={`documents:${item.id}`}
            itemId={item.id}
            features={features}
            busy={busy}
            onBusyChange={setBusy}
          />
          {!features.some((feature) =>
            ["read:item_documents", "create:item_documents"].includes(feature),
          ) && (
            <p>
              Você não tem permissão para consultar ou vincular documentos deste
              item.
            </p>
          )}
        </div>
        <div
          role="tabpanel"
          id="panel-vinculos"
          aria-labelledby="tab-vinculos"
          hidden={activeTab !== "vinculos"}
          tabIndex={0}
        >
          <AuditHistoryLink
            entity="collection_items"
            id={item.id}
            allowed={features.includes("read:audit_events")}
          />
          <ItemMovementsPanel
            key={`movements:${item.id}`}
            itemId={item.id}
            active={item.is_active}
            features={features}
            busy={busy}
            onBusyChange={setBusy}
          />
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
          {!features.some((feature) =>
            [
              "read:audit_events",
              "read:item_movements",
              "create:item_movements",
              "read:item_agent_roles",
              "create:item_agent_roles",
              "read:item_identifiers",
              "create:item_identifiers",
            ].includes(feature),
          ) && (
            <p>
              Você não tem permissão para consultar os históricos e vínculos
              deste item.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
