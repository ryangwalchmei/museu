import type { AuditEvent } from "models/audit-event";

export type AuditEventRecord = Omit<AuditEvent, "occurred_at"> & {
  occurred_at: string;
};

export const auditActionLabels: Record<string, string> = {
  create: "Cadastro",
  update: "Edição",
  soft_delete: "Exclusão",
  restore: "Restauração",
  publish: "Publicação",
  unpublish: "Retirada de publicação",
  approve: "Aprovação",
  cancel: "Cancelamento",
  void: "Invalidação",
  supersede: "Substituição",
  move: "Movimentação",
  close: "Encerramento",
};

export const auditEntityLabels: Record<string, string> = {
  collection_items: "Itens do acervo",
  item_identifiers: "Identificadores",
};

export const auditFieldLabels: Record<string, string> = {
  id: "Identificador",
  record_code: "Código de registro",
  title: "Título",
  collection_id: "Coleção",
  category_id: "Categoria",
  parent_item_id: "Item superior",
  item_id: "Item do acervo",
  identifier_type: "Tipo",
  value: "Código ou número",
  issuer_agent_id: "Emitido por",
  object_name: "Nome do objeto",
  production_start_year: "Ano inicial",
  production_end_year: "Ano final",
  cataloguing_status: "Catalogação",
  accession_status: "Incorporação",
  publication_status: "Publicação",
  published_at: "Publicado em",
  published_by: "Publicado por",
  is_featured: "Destaque",
  is_active: "Ativo",
  created_at: "Cadastrado em",
  updated_at: "Atualizado em",
  deleted_at: "Excluído em",
  deleted_by: "Excluído por",
};

export function formatAuditDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "short",
        timeStyle: "medium",
        timeZone: "America/Fortaleza",
      }).format(date);
}

export function formatAuditValue(field: string, value: unknown): string {
  if (value === null) return "Não informado";
  if (value === undefined) return "Campo ausente";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (typeof value === "string" && field.endsWith("_at"))
    return formatAuditDate(value);
  const statuses: Record<string, string> = {
    draft: "Rascunho",
    published: "Publicado",
    minimal: "Mínima",
    in_progress: "Em andamento",
    reviewed: "Revisada",
    not_accessioned: "Não incorporado",
    accessioned: "Incorporado",
    deaccessioned: "Baixado",
  };
  if (field.endsWith("_status") && typeof value === "string")
    return statuses[value] ?? value;
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

export function auditSubject(event: AuditEventRecord) {
  const data = event.after_data ?? event.before_data;
  return String(
    data?.title ?? data?.value ?? data?.record_code ?? event.entity_id,
  );
}
