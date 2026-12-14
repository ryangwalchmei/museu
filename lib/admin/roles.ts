import {
  featureCatalog,
  type FeatureCode,
} from "models/authorization/feature-catalog";

export interface RoleRecord {
  id: string;
  code: "standard" | "administrator" | "developer" | null;
  name: string;
  description: string | null;
  features: string[];
  is_system: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserRoleRecord {
  id: string;
  username: string;
  role_id: string | null;
  excluded_features: string[];
  features: string[];
  updated_at: string;
}

function isFeatureList(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((entry) => typeof entry === "string")
  );
}

export function isRoleRecord(value: unknown): value is RoleRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    ["id", "name", "created_at", "updated_at"].every(
      (field) => typeof record[field] === "string",
    ) &&
    [null, "standard", "administrator", "developer"].includes(
      record.code as string | null,
    ) &&
    (record.description === null || typeof record.description === "string") &&
    typeof record.is_system === "boolean" &&
    isFeatureList(record.features)
  );
}

export function isUserRoleRecord(value: unknown): value is UserRoleRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    ["id", "username", "updated_at"].every(
      (field) => typeof record[field] === "string",
    ) &&
    (record.role_id === null || typeof record.role_id === "string") &&
    isFeatureList(record.features) &&
    isFeatureList(record.excluded_features)
  );
}

export function canDelegateFeature(features: string[], code: string) {
  const definition = featureCatalog[code as FeatureCode];
  return (
    !features.includes("banned") &&
    !!definition &&
    definition.kind !== "system" &&
    (definition.kind !== "technical" || features.includes("dev")) &&
    features.includes(code)
  );
}

export function canEditRole(features: string[], role: RoleRecord) {
  return (
    !features.includes("banned") &&
    features.includes("read:roles") &&
    features.includes("update:roles") &&
    (!role.is_system || features.includes("dev")) &&
    role.features.every((code) => canDelegateFeature(features, code))
  );
}

export function canManageUserRole(features: string[]) {
  return (
    !features.includes("banned") &&
    features.includes("read:roles") &&
    features.includes("assign:roles")
  );
}

export function canManageCurrentAccess(
  features: string[],
  access: UserRoleRecord,
  roles: RoleRecord[],
) {
  const currentRole = roles.find((role) => role.id === access.role_id);
  if (access.role_id && !currentRole) return false;
  const currentFeatures =
    currentRole?.features ??
    access.features.filter(
      (code) => featureCatalog[code as FeatureCode]?.kind !== "system",
    );
  return (
    canManageUserRole(features) &&
    currentFeatures.every((code) => canDelegateFeature(features, code))
  );
}

export const roleFeatures = Object.keys(featureCatalog).filter(
  (code) => featureCatalog[code as FeatureCode].kind !== "system",
);
