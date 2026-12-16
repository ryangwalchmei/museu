import dynamic from "next/dynamic";
import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import AdminDialog from "./admin-dialog";
import { AdminFeaturesContext } from "./admin-features";
import styles from "styles/admin.module.css";

const CollectionForm = dynamic(() => import("./collection-form"));
const CategoryForm = dynamic(() => import("./category-form"));
const LocationForm = dynamic(() => import("./location-form"));
const AgentForm = dynamic(() => import("./agent-form"));
const DocumentForm = dynamic(() => import("./document-form"));
const ExhibitionForm = dynamic(() => import("./exhibition-form"));
const RoleForm = dynamic(() => import("./role-form"));
const CollectionItemCreateDialog = dynamic(
  () => import("./collection-item-create-dialog"),
);

export const relatedLabels = {
  collections: "coleção",
  categories: "categoria",
  locations: "localização",
  agents: "agente",
  documents: "documento",
  exhibitions: "exposição",
  roles: "papel",
  collection_items: "item",
};
export type RelatedResource = keyof typeof relatedLabels;
export type RelatedRecord = {
  id: string;
  name?: string;
  title?: string;
  code?: string | null;
  is_active?: boolean;
};
export function relatedLabel(record: RelatedRecord) {
  return [record.code, record.name ?? record.title].filter(Boolean).join(" · ");
}

export default function RelatedRecordCreateDialog({
  resource,
  initialName,
  features,
  onSaved,
  onClose,
}: {
  resource: RelatedResource;
  initialName: string;
  features: string[];
  onSaved: (record: RelatedRecord) => void;
  onClose: () => void;
}) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const callbacks = { onSaved, onCancel: onClose, onBusyChange: setBusy };
  // Portals keep native forms separate; stop React submit bubbling to the parent.
  return createPortal(
    <div onSubmit={(event) => event.stopPropagation()}>
      <AdminFeaturesContext value={features}>
        {resource === "collection_items" ? (
          <CollectionItemCreateDialog
            initialTitle={initialName}
            contextLabel="seleção atual"
            onSaved={onSaved}
            onClose={onClose}
          />
        ) : (
          <AdminDialog
            titleId={id}
            initialFocus={heading}
            busy={busy}
            onClose={onClose}
          >
            <div className={styles.formBody}>
              <h2 id={id} ref={heading} tabIndex={-1}>
                Cadastrar {relatedLabels[resource]}
              </h2>
              <p>
                Ao salvar, o registro será selecionado no formulário. Os dados
                já preenchidos serão mantidos.
              </p>
              <p>
                Este cadastro é independente e continuará salvo mesmo se você
                cancelar o formulário principal.
              </p>
            </div>
            {resource === "collections" && (
              <CollectionForm initialName={initialName} {...callbacks} />
            )}
            {resource === "categories" && (
              <CategoryForm initialName={initialName} {...callbacks} />
            )}
            {resource === "locations" && (
              <LocationForm initialName={initialName} {...callbacks} />
            )}
            {resource === "agents" && (
              <AgentForm initialName={initialName} {...callbacks} />
            )}
            {resource === "documents" && (
              <DocumentForm
                initialTitle={initialName}
                embedded
                canReadAgents={features.includes("read:agents")}
                canReadLocations={features.includes("read:locations")}
                {...callbacks}
              />
            )}
            {resource === "exhibitions" && (
              <ExhibitionForm
                initialName={initialName}
                features={features}
                {...callbacks}
              />
            )}
            {resource === "roles" && (
              <RoleForm
                initialName={initialName}
                viewerFeatures={features}
                {...callbacks}
              />
            )}
          </AdminDialog>
        )}
      </AdminFeaturesContext>
    </div>,
    document.body,
  );
}
