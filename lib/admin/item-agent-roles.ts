import type { ItemAgentRole } from "models/core/item-agent-role";

export type ItemAgentRoleRecord = Omit<
  ItemAgentRole,
  "created_at" | "updated_at" | "deleted_at"
> & {
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export const roleLabels = {
  creator: "Criador / autor",
  manufacturer: "Fabricante",
  designer: "Projetista",
  former_owner: "Proprietário anterior",
  user: "Usuário do objeto",
  other: "Outro papel",
};

export const attributionLabels = {
  confirmed: "Confirmada",
  attributed: "Atribuída",
  uncertain: "Incerta",
};

export function isItemAgentRole(value: unknown): value is ItemAgentRoleRecord {
  if (!value || typeof value !== "object") return false;
  const row = value as ItemAgentRoleRecord;
  return (
    typeof row.id === "string" &&
    typeof row.item_id === "string" &&
    typeof row.agent_id === "string" &&
    Object.hasOwn(roleLabels, row.role) &&
    Object.hasOwn(attributionLabels, row.attribution_status) &&
    [row.start_year, row.end_year].every(
      (year) => year === null || Number.isInteger(year),
    ) &&
    [row.date_description, row.source_document_id, row.notes].every(
      (text) => text === null || typeof text === "string",
    )
  );
}

export function participationPeriod(record: ItemAgentRoleRecord) {
  if (record.start_year !== null && record.end_year !== null)
    return record.start_year === record.end_year
      ? String(record.start_year)
      : `${record.start_year} a ${record.end_year}`;
  if (record.start_year !== null) return `A partir de ${record.start_year}`;
  if (record.end_year !== null) return `Até ${record.end_year}`;
  return "Período não informado";
}
