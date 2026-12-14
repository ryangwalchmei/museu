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
  item_movements: "Movimentações",
  acquisition_items: "Itens das aquisições",
  acquisitions: "Aquisições",
  exhibitions: "Exposições",
  loans: "Empréstimos",
  loan_items: "Itens dos empréstimos",
  entry_records: "Entradas",
  entry_items: "Itens das entradas",
  collection_items: "Itens do acervo",
  collections: "Coleções",
  categories: "Categorias",
  materials: "Materiais",
  agents: "Agentes",
  locations: "Localizações",
  documents: "Documentos",
  media: "Mídias",
  users: "Permissões de usuários",
  item_identifiers: "Identificadores",
  item_documents: "Documentos dos itens",
  item_media: "Mídias dos itens",
  item_agent_roles: "Participações e atribuições",
};

export const auditFieldLabels: Record<string, string> = {
  loan_id: "Empréstimo",
  agreed_value: "Valor acordado",
  dispatched_at: "Expedição",
  returned_at: "Devolução",
  loan_number: "Número do empréstimo",
  direction: "Direção do empréstimo",
  counterparty_agent_id: "Outra parte envolvida",
  contact_agent_id: "Contato",
  purpose: "Finalidade",
  due_on: "Devolução prevista",
  agreement_document_id: "Termo de empréstimo",
  insurance_document_id: "Documento de seguro",
  exhibition_id: "Exposição",
  exhibition_type: "Tipo de exposição",
  organizer_agent_id: "Organizador",
  curator_agent_id: "Curador",
  starts_on: "Início previsto",
  ends_on: "Término previsto",
  media_asset_id: "Mídia",
  caption: "Legenda",
  alt_text: "Descrição acessível",
  position: "Posição",
  is_cover: "Capa",
  is_public: "Vínculo público",
  agent_id: "Agente",
  role: "Papel",
  attribution_status: "Grau de certeza da atribuição",
  source_document_id: "Documento de fonte",
  sequence_number: "Sequência",
  from_location_id: "Local de origem",
  to_location_id: "Local de destino",
  moved_at: "Data do movimento",
  authorized_by: "Autorizado por",
  performed_by_agent_id: "Realizado por",
  document_id: "Documento comprobatório",
  acquisition_id: "Aquisição",
  entry_item_id: "Vínculo de entrada",
  accessioned_on: "Data de incorporação",
  acquisition_number: "Número da aquisição",
  method: "Forma de aquisição",
  source_agent_id: "Cedente ou vendedor",
  acquisition_date: "Data da aquisição",
  title_document_id: "Documento de propriedade",
  total_amount: "Valor total",
  currency: "Moeda",
  entry_number: "Número de entrada",
  entry_reason: "Motivo de entrada",
  depositor_agent_id: "Depositante",
  owner_agent_id: "Proprietário informado",
  received_at: "Recebido em",
  received_by: "Recebido por",
  expected_return_date: "Devolução prevista",
  receipt_document_id: "Comprovante de entrada",
  status: "Situação",
  closed_at: "Encerrado em",
  voided_at: "Invalidado em",
  voided_by: "Invalidado por",
  supersedes_id: "Substitui o registro",
  entry_id: "Entrada",
  outcome: "Desfecho",
  resolved_at: "Resolvido em",
  resolution_document_id: "Documento de resolução",
  created_by: "Cadastrado por",
  updated_by: "Atualizado por",
  cancelled_at: "Cancelado em",
  cancelled_by: "Cancelado por",
  id: "Identificador",
  name: "Nome",
  username: "Username",
  features: "Permissões",
  code: "Código",
  parent_id: "Registro superior",
  description: "Descrição",
  reference_uri: "Referência",
  agent_type: "Tipo de agente",
  alternative_names: "Nomes alternativos",
  start_year: "Ano inicial",
  end_year: "Ano final",
  location_type: "Tipo de localização",
  document_type: "Tipo de documento",
  reference_number: "Número de referência",
  document_date: "Data do documento",
  author_agent_id: "Autor",
  physical_location_id: "Localização física",
  access_level: "Acesso",
  original_filename: "Nome do arquivo",
  media_type: "Tipo de mídia",
  mime_type: "Formato",
  size_bytes: "Tamanho em bytes",
  width_px: "Largura",
  height_px: "Altura",
  duration_seconds: "Duração",
  creator_agent_id: "Criador",
  captured_at: "Capturado em",
  credit_line: "Créditos",
  rights_statement: "Direitos",
  publication_allowed: "Publicação permitida",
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
  if (value === "") return "Texto vazio";
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (typeof value === "string" && field.endsWith("_at"))
    return formatAuditDate(value);
  const statuses: Record<string, string> = {
    open: "Aberta",
    closed: "Encerrada",
    cancelled: "Cancelada",
    draft: "Rascunho",
    published: "Publicado",
    minimal: "Mínima",
    in_progress: "Em andamento",
    reviewed: "Revisada",
    not_accessioned: "Não incorporado",
    accessioned: "Incorporado",
    deaccessioned: "Baixado",
  };
  if (
    (field.endsWith("_status") || field === "status") &&
    typeof value === "string"
  )
    return statuses[value] ?? value;
  if (Array.isArray(value)) return value.length ? value.join(", ") : "Nenhuma";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

export function auditSubject(event: AuditEventRecord) {
  const data = event.after_data ?? event.before_data;
  return String(
    data?.title ??
      data?.entry_number ??
      data?.name ??
      data?.username ??
      data?.original_filename ??
      data?.value ??
      data?.record_code ??
      event.entity_id,
  );
}
