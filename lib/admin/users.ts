import type { AdminUserRecord } from "./types";

export const userStatusLabels = {
  active: "Ativo",
  pending: "Ativação pendente",
  inactive: "Inativo",
  blocked: "Banido",
  no_access: "Sem acesso",
} as const;

export function getUserStatus(
  user: AdminUserRecord,
): keyof typeof userStatusLabels {
  if (user.banned_at || user.features.includes("banned")) return "blocked";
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

export function canBanUser(
  features: string[],
  viewerUsername: string,
  target: AdminUserRecord,
) {
  return (
    features.includes("ban:user") &&
    !features.includes("banned") &&
    viewerUsername !== target.username &&
    !target.features.includes("dev") &&
    getUserStatus(target) !== "blocked"
  );
}

export interface BannedUserRecord {
  id: string;
  username: string;
  features: string[];
  banned_at: string;
  banned_by: string;
  banned_reason: string;
  updated_at: string;
}

export function isBannedUserRecord(value: unknown): value is BannedUserRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;

  return (
    [
      "id",
      "username",
      "banned_at",
      "banned_by",
      "banned_reason",
      "updated_at",
    ].every((field) => typeof item[field] === "string") &&
    Array.isArray(item.features) &&
    item.features.every((feature) => typeof feature === "string") &&
    item.features.includes("banned") &&
    !Number.isNaN(Date.parse(item.banned_at as string))
  );
}

export function canUnbanUser(features: string[], target: AdminUserRecord) {
  return (
    features.includes("unban:user") &&
    !features.includes("banned") &&
    getUserStatus(target) === "blocked"
  );
}

export interface UnbannedUserRecord {
  id: string;
  username: string;
  features: string[];
  banned_at: null;
  banned_by: null;
  banned_reason: null;
  updated_at: string;
}

export function isUnbannedUserRecord(
  value: unknown,
): value is UnbannedUserRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;

  return (
    ["id", "username", "updated_at"].every(
      (field) => typeof item[field] === "string",
    ) &&
    ["banned_at", "banned_by", "banned_reason"].every(
      (field) => item[field] === null,
    ) &&
    Array.isArray(item.features) &&
    item.features.every((feature) => typeof feature === "string") &&
    !item.features.includes("banned") &&
    !Number.isNaN(Date.parse(item.updated_at as string))
  );
}

export function formatUserPhone(phone: string | null) {
  if (!phone?.trim()) return "Telefone não informado";

  const digits = phone.replace(/\D/g, "");
  const hasCountryCode =
    digits.startsWith("55") && (digits.length === 12 || digits.length === 13);
  const national = hasCountryCode ? digits.slice(2) : digits;

  if (phone.trim().startsWith("+") && !hasCountryCode) return phone;
  if (national.length !== 10 && national.length !== 11) return phone;

  const area = national.slice(0, 2);
  const number = national.slice(2, -4);
  const ending = national.slice(-4);
  return `${hasCountryCode ? "+55 " : ""}(${area}) ${number}-${ending}`;
}

export function unformatUserPhone(phone: string | null) {
  if (!phone?.trim()) return "Telefone não informado";
  const phoneDigits = phone?.replace(/\D/g, "") || "";

  const unformatedPhone =
    !phone?.trim().startsWith("+") &&
    (phoneDigits.length === 10 || phoneDigits.length === 11)
      ? `55${phoneDigits}`
      : phoneDigits;

  return unformatedPhone;
}
