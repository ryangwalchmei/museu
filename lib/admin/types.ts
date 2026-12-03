export interface AdminViewer {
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

export function canManageLocations(features: string[]) {
  return (
    features.includes("read:locations") &&
    ["create:locations", "update:locations", "delete:locations"].some(
      (feature) => features.includes(feature),
    )
  );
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

export function canManageCollections(features: string[]) {
  return (
    features.includes("read:collections") &&
    ["create:collections", "update:collections", "remove:collections"].some(
      (feature) => features.includes(feature),
    )
  );
}

export function canManageUsers(features: string[]) {
  return (
    features.includes("read:user") && features.includes("read:user:others")
  );
}

export interface CategoryRecord extends CollectionRecord {
  code: string;
  parent_id: string | null;
}

export function canManageCategories(features: string[]) {
  return (
    features.includes("read:categories") &&
    ["create:categories", "update:categories", "remove:categories"].some(
      (feature) => features.includes(feature),
    )
  );
}

export function canAccessAdmin(features: string[]) {
  return (
    canManageCollections(features) ||
    canManageCategories(features) ||
    canManageLocations(features) ||
    canManageAgents(features) ||
    canManageMaterials(features) ||
    canManageMedia(features) ||
    canManageUsers(features)
  );
}

export type AdminFeature =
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
  | "update:user:others";

export function canAccessAdminFeature(
  features: string[],
  feature?: AdminFeature,
) {
  if (!feature) return canAccessAdmin(features);
  if (feature === "read:user:others") return canManageUsers(features);
  if (feature === "update:user:others") return canEditUserFeatures(features);
  if (feature.endsWith(":media"))
    return canManageMedia(features) && features.includes(feature);
  if (feature.endsWith(":materials"))
    return canManageMaterials(features) && features.includes(feature);
  if (feature.endsWith(":agents"))
    return canManageAgents(features) && features.includes(feature);
  if (feature.endsWith(":locations"))
    return canManageLocations(features) && features.includes(feature);
  if (feature.endsWith(":categories"))
    return canManageCategories(features) && features.includes(feature);
  return canManageCollections(features) && features.includes(feature);
}

export interface AdminUserRecord {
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
    canManageUsers(features) &&
    features.includes("dev") &&
    features.includes("update:user") &&
    features.includes("update:user:others")
  );
}

export type AgentRecord = Omit<
  import("models/core/agent").Agent,
  "created_at" | "updated_at" | "deleted_at" | "deleted_by"
> & { created_at: string; updated_at: string };
export function canManageAgents(features: string[]) {
  return (
    features.includes("read:agents") &&
    ["create:agents", "update:agents", "delete:agents"].some((feature) =>
      features.includes(feature),
    )
  );
}

export interface MaterialRecord extends CollectionRecord {
  reference_uri: string | null;
}
export function canManageMaterials(features: string[]) {
  return (
    features.includes("read:materials") &&
    ["create:materials", "update:materials", "delete:materials"].some(
      (feature) => features.includes(feature),
    )
  );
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

export function canManageMedia(features: string[]) {
  return (
    features.includes("read:media") &&
    ["create:media", "update:media", "delete:media"].some((feature) =>
      features.includes(feature),
    )
  );
}
