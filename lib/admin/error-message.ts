const fieldLabels: Record<string, string> = {
  loan_id: "Empréstimo",
  item_id: "Item do acervo",
  entry_id: "Entrada",
  entry_item_id: "Vínculo de entrada",
  acquisition_id: "Aquisição",
  accessioned_on: "Data de incorporação",
  source_agent_id: "Cedente ou vendedor",
  title_document_id: "Documento de transferência",
  acquisition_date: "Data da aquisição",
  agreement_document_id: "Termo de empréstimo",
  insurance_document_id: "Documento de seguro",
  counterparty_agent_id: "Outra parte envolvida",
  contact_agent_id: "Contato",
  starts_on: "Início previsto",
  due_on: "Devolução prevista",
  received_at: "Recebimento",
  dispatched_at: "Saída",
  returned_at: "Devolução",
  total_amount: "Valor total",
  agreed_value: "Valor acordado",
  currency: "Moeda",
  method: "Forma de aquisição",
  special_conditions: "Condições específicas",
  direction: "Direção",
  outcome: "Destinação",
};
const statusLabels: Record<string, string> = {
  draft: "rascunho",
  approved: "aprovado",
  active: "ativo",
  closed: "encerrado",
  cancelled: "cancelado",
  planned: "previsto",
  dispatched: "enviado",
  received: "recebido",
  returned: "devolvido",
  pending: "pendente",
  open: "aberto",
};

/** Translate known API templates only; never rewrite user-authored content. */
export function adminErrorMessage(message: string, action: string): string {
  const field = /^O campo ([a-z_]+) é inválido\.$/.exec(message)?.[1];
  const heading =
    field && fieldLabels[field]
      ? `Confira o campo “${fieldLabels[field]}”.`
      : message;
  const hint = action.replace(
    /no estado: ([a-z_, ]+)\./g,
    (match, states: string) => {
      const values = states.split(", ");
      return values.every((value) => statusLabels[value])
        ? `na situação: ${values.map((value) => statusLabels[value]).join(", ")}.`
        : match;
    },
  );
  return `${heading} ${hint}`.trim();
}
