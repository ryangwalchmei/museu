export interface AdminViewer {
  email: string;
  avatar_url?: string | null;
  username: string;
  features: string[];
}

export interface LocationRecord extends CollectionRecord {
  code: string;
  parent_id: string | null;
  location_type: import("models/core/location").LocationType;
  address: string | null;
  access_notes: string | null;
}

export function canViewLocations(features: string[]) {
  return features.includes("read:locations");
}

export interface AdminPageProps {
  viewer: AdminViewer;
  allowed: boolean;
}

export interface CollectionRecord {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export function canViewCollections(features: string[]) {
  return features.includes("read:collections");
}

export function canViewUsers(features: string[]) {
  return (
    features.includes("read:user") && features.includes("read:user:others")
  );
}

export interface CategoryRecord extends CollectionRecord {
  code: string;
  parent_id: string | null;
}

export function canViewCategories(features: string[]) {
  return features.includes("read:categories");
}

export function canViewEntryRecords(features: string[]) {
  return features.includes("read:entry_records");
}

export function canManageInvitations(features: string[]) {
  return (
    !features.includes("banned") &&
    features.includes("create:user") &&
    features.includes("assign:roles")
  );
}

export function canAccessAdmin(features: string[]) {
  return (
    canManageInvitations(features) ||
    features.includes("read:roles") ||
    features.includes("read:loans") ||
    features.includes("read:exhibitions") ||
    features.includes("read:acquisitions") ||
    canViewEntryRecords(features) ||
    canViewCollections(features) ||
    canViewCategories(features) ||
    canViewLocations(features) ||
    canViewAgents(features) ||
    canViewMaterials(features) ||
    canViewMedia(features) ||
    canViewDocuments(features) ||
    canViewCollectionItems(features) ||
    canViewUsers(features) ||
    features.includes("read:audit_events")
  );
}

export type AdminFeature =
  | "create:user"
  | "read:roles"
  | "create:roles"
  | "update:roles"
  | "assign:roles"
  | "read:loan_items"
  | "create:loan_items"
  | "update:loan_items"
  | "void:loan_items"
  | "cancel:loan_items"
  | "dispatch:loan_items"
  | "receive:loan_items"
  | "return:loan_items"
  | "approve:loans"
  | "activate:loans"
  | "close:loans"
  | "read:loans"
  | "create:loans"
  | "update:loans"
  | "cancel:loans"
  | "read:exhibitions"
  | "create:exhibitions"
  | "update:exhibitions"
  | "schedule:exhibitions"
  | "cancel:exhibitions"
  | "delete:exhibitions"
  | "read:item_movements"
  | "create:item_movements"
  | "supersede:item_movements"
  | "void:item_movements"
  | "approve:acquisitions"
  | "read:acquisition_items"
  | "create:acquisition_items"
  | "update:acquisition_items"
  | "void:acquisition_items"
  | "read:acquisitions"
  | "create:acquisitions"
  | "update:acquisitions"
  | "cancel:acquisitions"
  | "close:entry_records"
  | "read:entry_items"
  | "create:entry_items"
  | "update:entry_items"
  | "resolve:entry_items"
  | "void:entry_items"
  | "supersede:entry_items"
  | "read:entry_records"
  | "create:entry_records"
  | "update:entry_records"
  | "receive:entry_records"
  | "cancel:entry_records"
  | "read:audit_events"
  | "read:item_documents"
  | "create:item_documents"
  | "update:item_documents"
  | "delete:item_documents"
  | "read:item_media"
  | "create:item_media"
  | "update:item_media"
  | "delete:item_media"
  | "read:item_agent_roles"
  | "create:item_agent_roles"
  | "update:item_agent_roles"
  | "delete:item_agent_roles"
  | "read:item_identifiers"
  | "create:item_identifiers"
  | "update:item_identifiers"
  | "delete:item_identifiers"
  | "read:collection_items"
  | "create:collection_items"
  | "update:collection_items"
  | "delete:collection_items"
  | "read:documents"
  | "create:documents"
  | "update:documents"
  | "delete:documents"
  | "read:media"
  | "create:media"
  | "update:media"
  | "delete:media"
  | "read:materials"
  | "create:materials"
  | "update:materials"
  | "delete:materials"
  | "read:agents"
  | "create:agents"
  | "update:agents"
  | "delete:agents"
  | "read:locations"
  | "create:locations"
  | "update:locations"
  | "delete:locations"
  | "read:categories"
  | "create:categories"
  | "update:categories"
  | "remove:categories"
  | "read:collections"
  | "create:collections"
  | "update:collections"
  | "remove:collections"
  | "read:user:others"
  | "update:user:others"
  | "ban:user"
  | "unban:user";

export function canAccessAdminFeature(
  features: string[],
  feature?: AdminFeature,
) {
  if (features.includes("banned")) return false;
  if (!feature) return canAccessAdmin(features);
  if (feature === "create:user") return canManageInvitations(features);
  if (feature.endsWith(":roles"))
    return features.includes("read:roles") && features.includes(feature);
  if (feature === "ban:user" || feature === "unban:user")
    return features.includes(feature);
  if (feature === "read:audit_events") return features.includes(feature);
  if (feature === "read:user:others") return canViewUsers(features);
  if (feature === "update:user:others") return canEditUserFeatures(features);
  if (feature.endsWith(":item_movements"))
    return canViewCollectionItems(features) && features.includes(feature);

  if (feature.endsWith(":item_documents"))
    return canViewCollectionItems(features) && features.includes(feature);

  if (feature.endsWith(":item_media"))
    return canViewCollectionItems(features) && features.includes(feature);

  if (feature.endsWith(":item_agent_roles"))
    return canViewCollectionItems(features) && features.includes(feature);

  if (feature.endsWith(":item_identifiers"))
    return canViewCollectionItems(features) && features.includes(feature);

  if (feature.endsWith(":collection_items"))
    return canViewCollectionItems(features) && features.includes(feature);

  if (feature.endsWith(":entry_items"))
    return canViewEntryRecords(features) && features.includes(feature);

  if (feature.endsWith(":acquisition_items"))
    return features.includes("read:acquisitions") && features.includes(feature);

  if (feature.endsWith(":loan_items"))
    return features.includes("read:loans") && features.includes(feature);

  if (feature.endsWith(":loans"))
    return features.includes("read:loans") && features.includes(feature);

  if (feature.endsWith(":exhibitions"))
    return features.includes("read:exhibitions") && features.includes(feature);

  if (feature.endsWith(":acquisitions"))
    return features.includes("read:acquisitions") && features.includes(feature);

  if (feature.endsWith(":entry_records"))
    return canViewEntryRecords(features) && features.includes(feature);

  if (feature.endsWith(":documents"))
    return canViewDocuments(features) && features.includes(feature);
  if (feature.endsWith(":media"))
    return canViewMedia(features) && features.includes(feature);
  if (feature.endsWith(":materials"))
    return canViewMaterials(features) && features.includes(feature);
  if (feature.endsWith(":agents"))
    return canViewAgents(features) && features.includes(feature);
  if (feature.endsWith(":locations"))
    return canViewLocations(features) && features.includes(feature);
  if (feature.endsWith(":categories"))
    return canViewCategories(features) && features.includes(feature);
  return canViewCollections(features) && features.includes(feature);
}

export interface AdminUserRecord {
  avatar_url?: string | null;
  id: string;
  username: string;
  email: string;
  phone: string | null;
  features: string[];
  banned_at: string | null;
  deactivated_at: string | null;
  created_at: string;
  updated_at: string;
}

export function canEditUserFeatures(features: string[]) {
  return (
    canViewUsers(features) &&
    features.includes("dev") &&
    features.includes("update:user") &&
    features.includes("update:user:others")
  );
}

export type AgentRecord = Omit<
  import("models/core/agent").Agent,
  "created_at" | "updated_at" | "deleted_at" | "deleted_by"
> & { created_at: string; updated_at: string };
export function canViewAgents(features: string[]) {
  return features.includes("read:agents");
}

export interface MaterialRecord extends CollectionRecord {
  reference_uri: string | null;
}
export function canViewMaterials(features: string[]) {
  return features.includes("read:materials");
}

export type MediaRecord = Omit<
  import("models/core/media").Media,
  "captured_at" | "created_at" | "updated_at" | "deleted_at"
> & {
  captured_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export function canViewMedia(features: string[]) {
  return features.includes("read:media");
}

export function canViewDocuments(features: string[]) {
  return features.includes("read:documents");
}
export type DocumentRecord = Omit<
  import("models/core/document").Document,
  "document_date" | "created_at" | "updated_at" | "deleted_at"
> & {
  document_date: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export function canViewCollectionItems(features: string[]) {
  return features.includes("read:collection_items");
}

export type CollectionItemRecord = Omit<
  import("models/core/collection-item").CollectionItem,
  "published_at" | "created_at" | "updated_at" | "deleted_at"
> & {
  published_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};
