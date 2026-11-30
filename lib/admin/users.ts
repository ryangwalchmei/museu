import type { AdminUserRecord } from "./types";

export const userStatusLabels = {
  active: "Ativo",
  pending: "Ativação pendente",
  inactive: "Inativo",
  blocked: "Bloqueado",
  no_access: "Sem acesso",
} as const;

export function getUserStatus(
  user: AdminUserRecord,
): keyof typeof userStatusLabels {
  if (user.banned_at) return "blocked";
  if (user.deactivated_at) return "inactive";
  if (user.features.includes("read:activation_token")) return "pending";
  return user.features.includes("create:session") ? "active" : "no_access";
}

export function isAdminUserRecord(value: unknown): value is AdminUserRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    ["id", "username", "email", "created_at", "updated_at"].every(
      (key) => typeof item[key] === "string",
    ) &&
    ["phone", "banned_at", "deactivated_at"].every(
      (key) => item[key] === null || typeof item[key] === "string",
    ) &&
    Array.isArray(item.features) &&
    item.features.every((feature) => typeof feature === "string")
  );
}
