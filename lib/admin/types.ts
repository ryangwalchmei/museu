export interface AdminViewer {
  username: string;
  features: string[];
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
    canManageUsers(features)
  );
}

export type AdminFeature =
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
