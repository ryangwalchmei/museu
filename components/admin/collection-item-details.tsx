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
import AdminIcon from "./icons";
import detailStyles from "styles/item-details.module.css";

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
  const identification = [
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
    ["Catalogação", cataloguingLabels[item.cataloguing_status]],
    ["Incorporação", accessionLabels[item.accession_status]],
  ];
  const productionYears = [item.production_start_year, item.production_end_year]
    .filter((year) => year !== null && year !== undefined)
    .join(" – ");
  const origin = [
    ["Período de produção", productionYears],
    ["Descrição da data", item.production_date_description],
    ["Local de produção", item.production_place],
    ["Procedência", item.provenance_summary],
    ["Inscrições", item.inscriptions],
  ].filter(
    ([, value]) => value !== null && value !== undefined && value !== "",
  );
  const isPublic = item.is_active && item.publication_status === "published";
  const record = [
    [
      "Item superior",
      parent
        ? `${parent.record_code} — ${parent.title}`
        : item.parent_item_id
          ? "Item vinculado indisponível"
          : "Item independente",
    ],
    ["Cadastrado em", formatCollectionDate(item.created_at)],
    ["Atualizado em", formatCollectionDate(item.updated_at)],
    [
      "Publicado em",
      item.published_at
        ? formatCollectionDate(item.published_at)
        : "Ainda não publicado",
    ],
  ];
  const tabs = [
    { id: "informacoes", label: "Informações", icon: "info" as const },
    { id: "midias", label: "Mídias", icon: "media" as const },
    { id: "documentos", label: "Documentos", icon: "documents" as const },
    { id: "vinculos", label: "Histórico e vínculos", icon: "history" as const },
  ];

  return (
    <section className={`${styles.panel} ${detailStyles.ficha}`}>
      <header className={detailStyles.header}>
        <div className={detailStyles.heading}>
          <div className={detailStyles.identity}>
            <span className={detailStyles.code}>{item.record_code}</span>
            <CollectionItemStatus item={item} />
          </div>
          <h1>{item.title}</h1>
          <p className={detailStyles.visibility}>
            {isPublic
              ? "Publicado para consulta de visitantes."
              : "Acesso restrito à equipe com permissão."}
          </p>
        </div>
        <div className={detailStyles.actions}>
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
              <AdminIcon name="print" />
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
              <AdminIcon name="edit" />
              Editar item
            </Link>
          )}
        </div>
      </header>
      <div
        className={detailStyles.tabs}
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
            <AdminIcon name={tab.icon} />
            {tab.label}
          </button>
        ))}
      </div>
      <div className={detailStyles.content}>
        <div
          role="tabpanel"
          id="panel-informacoes"
          aria-labelledby="tab-informacoes"
          hidden={activeTab !== "informacoes"}
          tabIndex={0}
        >
          <div className={detailStyles.overview}>
            <div className={detailStyles.gallery}>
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
            </div>
            <section
              aria-labelledby="item-identification-title"
              className={detailStyles.identification}
            >
              <p className={detailStyles.sectionLabel}>FICHA DO ACERVO</p>
              <h2 id="item-identification-title">Identificação do item</h2>
              <dl className={detailStyles.facts}>
                {identification.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd className={!value ? detailStyles.missing : undefined}>
                      {value || "Não informado"}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
          <div className={detailStyles.detailsGrid}>
            <section
              className={detailStyles.card}
              aria-labelledby="item-description-title"
            >
              <div className={detailStyles.cardTitle}>
                <AdminIcon name="documents" />
                <h2 id="item-description-title">Descrição e contexto</h2>
              </div>
              {item.description || item.historical_context ? (
                <div className={detailStyles.narrative}>
                  {item.description && (
                    <div>
                      <h3>Descrição</h3>
                      <p>{item.description}</p>
                    </div>
                  )}
                  {item.historical_context && (
                    <div>
                      <h3>Contexto histórico</h3>
                      <p>{item.historical_context}</p>
                    </div>
                  )}
                </div>
              ) : (
                <p className={detailStyles.empty}>
                  A descrição e o contexto histórico ainda não foram
                  preenchidos.
                </p>
              )}
            </section>
            <section
              className={detailStyles.card}
              aria-labelledby="item-origin-title"
            >
              <div className={detailStyles.cardTitle}>
                <AdminIcon name="locations" />
                <h2 id="item-origin-title">Origem e produção</h2>
              </div>
              {origin.length ? (
                <dl className={detailStyles.facts}>
                  {origin.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className={detailStyles.empty}>
                  As informações de produção e procedência ainda não foram
                  preenchidas.
                </p>
              )}
            </section>
          </div>
          <section
            className={detailStyles.notes}
            aria-labelledby="item-notes-title"
          >
            <div className={detailStyles.cardTitle}>
              <AdminIcon name="lock" />
              <h2 id="item-notes-title">Notas internas</h2>
              <span>Somente equipe</span>
            </div>
            <p
              className={
                item.internal_notes ? detailStyles.noteText : detailStyles.empty
              }
            >
              {item.internal_notes || "Nenhuma nota interna registrada."}
            </p>
          </section>
          <section
            className={detailStyles.record}
            aria-label="Dados do registro"
          >
            <dl className={detailStyles.facts}>
              {record.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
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
