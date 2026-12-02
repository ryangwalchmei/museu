import type { AgentRecord } from "./types";

export const agentTypeLabels: Record<AgentRecord["agent_type"], string> = {
  person: "Pessoa",
  organization: "Organização",
  family: "Família",
  group: "Grupo",
  other: "Outro",
};
export const agentTextFields = [
  { name: "name", label: "Nome principal", max: 255, group: "Identificação" },
  {
    name: "alternative_names",
    label: "Nomes alternativos",
    multiline: true,
    hint: "Um nome por linha. Inclua pseudônimos, siglas ou outras formas do nome.",
    group: "Identificação",
  },
  {
    name: "biography",
    label: "Biografia ou histórico",
    multiline: true,
    max: 10000,
    group: "História e datas",
  },
  {
    name: "start_year",
    label: "Ano de nascimento ou início",
    type: "number",
    group: "História e datas",
  },
  {
    name: "end_year",
    label: "Ano de falecimento ou encerramento",
    type: "number",
    group: "História e datas",
  },
  {
    name: "date_description",
    label: "Descrição das datas",
    max: 500,
    hint: "Registre aproximações ou incertezas, como “cerca de 1920”.",
    group: "História e datas",
  },
  { name: "email", label: "E-mail", type: "email", max: 255, group: "Contato" },
  { name: "phone", label: "Telefone", type: "tel", max: 50, group: "Contato" },
  {
    name: "address",
    label: "Endereço",
    multiline: true,
    max: 1000,
    group: "Contato",
  },
  {
    name: "website_url",
    label: "Site",
    type: "url",
    hint: "Endereço completo, começando com https:// ou http://.",
    group: "Contato",
  },
  {
    name: "internal_notes",
    label: "Observações internas",
    multiline: true,
    max: 5000,
    group: "Uso interno",
  },
] as const;
export type AgentTextField = (typeof agentTextFields)[number]["name"];
export type AgentDraft = Record<AgentTextField, string> & {
  agent_type: AgentRecord["agent_type"];
  is_active: boolean;
};
export function createAgentDraft(agent?: AgentRecord): AgentDraft {
  return {
    agent_type: agent?.agent_type ?? "person",
    name: agent?.name ?? "",
    alternative_names: agent?.alternative_names.join("\n") ?? "",
    biography: agent?.biography ?? "",
    start_year: agent?.start_year?.toString() ?? "",
    end_year: agent?.end_year?.toString() ?? "",
    date_description: agent?.date_description ?? "",
    email: agent?.email ?? "",
    phone: agent?.phone ?? "",
    address: agent?.address ?? "",
    website_url: agent?.website_url ?? "",
    internal_notes: agent?.internal_notes ?? "",
    is_active: agent?.is_active ?? true,
  };
}
export function validateAgentDraft(draft: AgentDraft) {
  const errors: Partial<Record<AgentTextField, string>> = {};
  if (!draft.name.trim()) errors.name = "Informe o nome principal do agente.";
  for (const field of agentTextFields) {
    if ("max" in field && draft[field.name].trim().length > field.max)
      errors[field.name] =
        `Use até ${field.max.toLocaleString("pt-BR")} caracteres.`;
  }
  const names = draft.alternative_names
    .split(/\r?\n/)
    .map((name) => name.trim())
    .filter(Boolean);
  if (new Set(names.map((name) => name.toLowerCase())).size !== names.length)
    errors.alternative_names = "Remova os nomes alternativos duplicados.";
  for (const field of ["start_year", "end_year"] as const) {
    if (
      draft[field].trim() &&
      (!/^-?\d+$/.test(draft[field].trim()) ||
        Number(draft[field]) < -2147483648 ||
        Number(draft[field]) > 2147483647)
    )
      errors[field] = "Informe um ano inteiro válido ou deixe vazio.";
  }
  if (
    !errors.start_year &&
    !errors.end_year &&
    draft.start_year.trim() &&
    draft.end_year.trim() &&
    Number(draft.start_year) > Number(draft.end_year)
  )
    errors.end_year = "O ano final não pode ser anterior ao ano inicial.";
  if (
    draft.email.trim() &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())
  )
    errors.email = "Informe um e-mail válido.";
  if (draft.website_url.trim()) {
    try {
      const url = new URL(draft.website_url.trim());
      if (
        !["http:", "https:"].includes(url.protocol) ||
        !url.hostname ||
        url.username ||
        url.password
      )
        throw new Error();
    } catch {
      errors.website_url =
        "Informe uma URL HTTP ou HTTPS válida, sem credenciais.";
    }
  }
  return errors;
}
export function agentPayload(draft: AgentDraft) {
  const optional = (value: string) => value.trim() || null;
  return {
    agent_type: draft.agent_type,
    name: draft.name.trim(),
    is_active: draft.is_active,
    alternative_names: draft.alternative_names
      .split(/\r?\n/)
      .map((name) => name.trim())
      .filter(Boolean),
    biography: optional(draft.biography),
    start_year: draft.start_year.trim() ? Number(draft.start_year) : null,
    end_year: draft.end_year.trim() ? Number(draft.end_year) : null,
    date_description: optional(draft.date_description),
    email: optional(draft.email),
    phone: optional(draft.phone),
    address: optional(draft.address),
    website_url: optional(draft.website_url),
    internal_notes: optional(draft.internal_notes),
  };
}
export function isAgentRecord(value: unknown): value is AgentRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.agent_type === "string" &&
    Object.hasOwn(agentTypeLabels, item.agent_type) &&
    Array.isArray(item.alternative_names) &&
    item.alternative_names.every((name) => typeof name === "string") &&
    [
      "biography",
      "date_description",
      "email",
      "phone",
      "address",
      "website_url",
      "internal_notes",
    ].every((key) => item[key] === null || typeof item[key] === "string") &&
    ["start_year", "end_year"].every(
      (key) =>
        item[key] === null ||
        (typeof item[key] === "number" && Number.isInteger(item[key])),
    ) &&
    typeof item.is_active === "boolean" &&
    typeof item.created_at === "string" &&
    typeof item.updated_at === "string"
  );
}
