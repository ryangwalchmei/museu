export interface InvitationRecord {
  id: string;
  email: string;
  role_id: string;
  additional_features: string[];
  excluded_features: string[];
  expires_at: string;
  last_sent_at: string;
  created_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
}

export function isInvitationRecord(value: unknown): value is InvitationRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    [
      "id",
      "email",
      "role_id",
      "expires_at",
      "last_sent_at",
      "created_at",
    ].every((field) => typeof record[field] === "string") &&
    ["additional_features", "excluded_features"].every(
      (field) =>
        Array.isArray(record[field]) &&
        (record[field] as unknown[]).every((code) => typeof code === "string"),
    ) &&
    ["accepted_at", "revoked_at"].every(
      (field) => record[field] === null || typeof record[field] === "string",
    )
  );
}

export function invitationStatus(invitation: InvitationRecord, now: number) {
  if (invitation.accepted_at) return "Aceito";
  if (invitation.revoked_at) return "Revogado";
  return Date.parse(invitation.expires_at) <= now ? "Expirado" : "Pendente";
}
