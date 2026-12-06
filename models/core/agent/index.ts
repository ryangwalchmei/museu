import auditEvent, { type AuditContext } from "models/audit-event";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";

export const AGENT_TYPES = [
  "person",
  "organization",
  "family",
  "group",
  "other",
] as const;

export type AgentType = (typeof AGENT_TYPES)[number];

export interface Agent {
  id: string;
  agent_type: AgentType;
  name: string;
  alternative_names: string[];
  biography: string | null;
  start_year: number | null;
  end_year: number | null;
  date_description: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  website_url: string | null;
  internal_notes: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  deleted_by: string | null;
}

export interface CreateAgentInput {
  agent_type?: AgentType;
  name: string;
  alternative_names?: string[];
  biography?: string | null;
  start_year?: number | null;
  end_year?: number | null;
  date_description?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  website_url?: string | null;
  internal_notes?: string | null;
  is_active?: boolean;
}

export type UpdateAgentInput = Partial<CreateAgentInput>;

export interface FindAllAgentsOptions {
  includeInactive?: boolean;
  agentType?: AgentType;
  search?: string;
}

const EDITABLE_FIELDS = [
  "agent_type",
  "name",
  "alternative_names",
  "biography",
  "start_year",
  "end_year",
  "date_description",
  "email",
  "phone",
  "address",
  "website_url",
  "internal_notes",
  "is_active",
] as const;

async function create(
  agentInputValues: CreateAgentInput,
  context: AuditContext = { actor_type: "system" },
): Promise<Agent> {
  validateAgent(agentInputValues);

  const agentCreated = await auditEvent.runMutation<Agent>(
    "agents",
    "create",
    context,
    {
      text: `
      INSERT INTO
        agents (
          agent_type, name, alternative_names, biography, start_year,
          end_year, date_description, email, phone, address,
          website_url, internal_notes, is_active
        )
      VALUES
        ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING
        *
      ;
    `,
      values: [
        agentInputValues.agent_type ?? "person",
        agentInputValues.name.trim(),
        normalizeAlternativeNames(agentInputValues.alternative_names ?? []),
        agentInputValues.biography?.trim() ?? null,
        agentInputValues.start_year ?? null,
        agentInputValues.end_year ?? null,
        agentInputValues.date_description?.trim() ?? null,
        agentInputValues.email?.trim() ?? null,
        agentInputValues.phone?.trim() ?? null,
        agentInputValues.address?.trim() ?? null,
        agentInputValues.website_url?.trim() ?? null,
        agentInputValues.internal_notes?.trim() ?? null,
        agentInputValues.is_active ?? true,
      ],
    },
  );

  return agentCreated.rows[0];
}

async function findOneById(agentId: string): Promise<Agent | undefined> {
  validateAgentId(agentId);

  const agents = await database.query<Agent>({
    text: `
      SELECT
        *
      FROM
        agents
      WHERE
        id = $1
        AND deleted_at IS NULL
      ;
    `,
    values: [agentId],
  });

  return agents.rows[0];
}

async function findAll(options: FindAllAgentsOptions = {}): Promise<Agent[]> {
  if (options.agentType !== undefined) {
    validateAgentType(options.agentType);
  }

  if (
    options.includeInactive !== undefined &&
    typeof options.includeInactive !== "boolean"
  ) {
    throw new ValidationError({
      message: "Filtro de agentes inativos é inválido.",
      action: "Informe um valor booleano para includeInactive.",
    });
  }

  if (options.search !== undefined && typeof options.search !== "string") {
    throw new ValidationError({
      message: "Termo de pesquisa inválido.",
      action: "Informe um texto válido para pesquisa.",
    });
  }

  const agents = await database.query<Agent>({
    text: `
      SELECT
        *
      FROM
        agents
      WHERE
        deleted_at IS NULL
        AND ($1::boolean OR is_active = TRUE)
        AND ($2::text IS NULL OR agent_type = $2)
        AND (
          $3::text IS NULL
          OR strpos(lower(name), lower($3)) > 0
          OR EXISTS (
            SELECT
              1
            FROM
              unnest(alternative_names) AS alternative_name(value)
            WHERE
              strpos(lower(alternative_name.value), lower($3)) > 0
          )
        )
      ORDER BY
        created_at DESC,
        updated_at DESC,
        id DESC
      ;
    `,
    values: [
      options.includeInactive ?? false,
      options.agentType ?? null,
      options.search?.trim() || null,
    ],
  });

  return agents.rows;
}

async function update(
  agentId: string,
  agentInputValues: UpdateAgentInput,
  context: AuditContext = { actor_type: "system" },
): Promise<Agent> {
  const agentFound = await findOneById(agentId);

  if (!agentFound) {
    throw agentNotFound();
  }

  validateAgent(agentInputValues, agentFound);

  const fields: string[] = [];
  const values: unknown[] = [agentId];

  for (const field of EDITABLE_FIELDS) {
    const value = agentInputValues[field];

    if (value === undefined) {
      continue;
    }

    if (field === "alternative_names" && Array.isArray(value)) {
      values.push(normalizeAlternativeNames(value));
    } else if (typeof value === "string") {
      values.push(value.trim());
    } else {
      values.push(value);
    }

    fields.push(`${field} = $${values.length}`);
  }

  fields.push("updated_at = now()");

  const agentUpdated = await auditEvent.runMutation<Agent>(
    "agents",
    "update",
    context,
    {
      text: `
      UPDATE
        agents
      SET
        ${fields.join(",\n        ")}
      WHERE
        id = $1
        AND deleted_at IS NULL
      RETURNING
        *
      ;
    `,
      values,
    },
    agentId,
  );

  if (!agentUpdated.rows[0]) {
    throw agentNotFound();
  }

  return agentUpdated.rows[0];
}

async function softDelete(
  agentId: string,
  userId: string,
  context: AuditContext = { actor_type: "system" },
): Promise<Agent> {
  validateAgentId(agentId);

  const agentDeleted = await auditEvent.runMutation<Agent>(
    "agents",
    "soft_delete",
    context,
    {
      text: `
      UPDATE
        agents
      SET
        is_active = FALSE,
        deleted_at = now(),
        deleted_by = $2,
        updated_at = now()
      WHERE
        id = $1
        AND deleted_at IS NULL
      RETURNING
        *
      ;
    `,
      values: [agentId, userId],
    },
    agentId,
  );

  if (!agentDeleted.rows[0]) {
    throw agentNotFound();
  }

  return agentDeleted.rows[0];
}

function validateAgent(input: UpdateAgentInput, currentAgent?: Agent): void {
  const isUpdate = currentAgent !== undefined;

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError({
      message: "Dados do agente são inválidos.",
      action: "Informe dados válidos para o agente.",
    });
  }

  if (
    isUpdate &&
    EDITABLE_FIELDS.every((field) => input[field] === undefined)
  ) {
    throw new ValidationError({
      message: "Nenhum dado foi enviado para atualização.",
      action: "Preencha os campos requeridos e tente novamente.",
    });
  }

  if (input.agent_type !== undefined) {
    validateAgentType(input.agent_type);
  }

  if (!isUpdate || input.name !== undefined) {
    if (typeof input.name !== "string" || !input.name.trim()) {
      throw new ValidationError({
        message: "Nome do agente é obrigatório.",
        action: "Insira um nome válido para o agente.",
      });
    }

    if (input.name.trim().length > 255) {
      throw new ValidationError({
        message: "Nome do agente não pode ter mais de 255 caracteres.",
        action: "Reduza o tamanho do nome do agente.",
      });
    }
  }

  if (input.alternative_names !== undefined) {
    if (
      !Array.isArray(input.alternative_names) ||
      input.alternative_names.some(
        (name) => typeof name !== "string" || !name.trim(),
      )
    ) {
      throw new ValidationError({
        message: "Nomes alternativos do agente são inválidos.",
        action: "Informe uma lista de nomes válidos para o agente.",
      });
    }

    if (
      new Set(input.alternative_names.map((name) => name.trim().toLowerCase()))
        .size !== input.alternative_names.length
    ) {
      throw new ValidationError({
        message: "O agente possui nomes alternativos duplicados.",
        action: "Remova os nomes alternativos duplicados.",
      });
    }
  }

  validateOptionalText(input.biography, "Biografia", 10000);
  validateOptionalText(input.date_description, "Descrição das datas", 500);
  validateOptionalText(input.email, "E-mail", 255);
  validateOptionalText(input.phone, "Telefone", 50);
  validateOptionalText(input.address, "Endereço", 1000);
  validateOptionalText(input.website_url, "Site");
  validateOptionalText(input.internal_notes, "Observações internas", 5000);

  if (
    typeof input.email === "string" &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())
  ) {
    throw new ValidationError({
      message: "E-mail do agente é inválido.",
      action: "Informe um endereço de e-mail válido.",
    });
  }

  if (typeof input.website_url === "string") {
    try {
      const url = new URL(input.website_url.trim());
      if (
        !["http:", "https:"].includes(url.protocol) ||
        !url.hostname ||
        url.username ||
        url.password
      ) {
        throw new Error("Invalid URL");
      }
    } catch {
      throw new ValidationError({
        message: "URL do site do agente é inválida.",
        action: "Informe uma URL válida com HTTP ou HTTPS.",
      });
    }
  }

  validateYear(input.start_year, "inicial");
  validateYear(input.end_year, "final");

  const startYear =
    input.start_year !== undefined
      ? input.start_year
      : (currentAgent?.start_year ?? null);
  const endYear =
    input.end_year !== undefined
      ? input.end_year
      : (currentAgent?.end_year ?? null);

  if (startYear !== null && endYear !== null && startYear > endYear) {
    throw new ValidationError({
      message: "O ano inicial do agente não pode ser maior que o ano final.",
      action: "Informe um intervalo de anos válido.",
    });
  }

  if (input.is_active !== undefined && typeof input.is_active !== "boolean") {
    throw new ValidationError({
      message: "Status do agente é inválido.",
      action: "Informe um valor booleano para o status do agente.",
    });
  }
}

function validateAgentType(value: unknown): void {
  if (
    typeof value !== "string" ||
    !AGENT_TYPES.some((type) => type === value)
  ) {
    throw new ValidationError({
      message: "Tipo do agente é inválido.",
      action: "Selecione um tipo de agente válido.",
    });
  }
}

function validateOptionalText(
  value: unknown,
  fieldName: string,
  maxLength?: number,
): void {
  if (value === undefined || value === null) {
    return;
  }

  if (typeof value !== "string" || !value.trim()) {
    throw new ValidationError({
      message: `Campo "${fieldName}" do agente é inválido.`,
      action: "Informe um texto válido ou não preencha esse campo.",
    });
  }

  if (maxLength !== undefined && value.trim().length > maxLength) {
    throw new ValidationError({
      message: `Campo "${fieldName}" do agente não pode ter mais de ${maxLength} caracteres.`,
      action: `Reduza o tamanho do campo "${fieldName}".`,
    });
  }
}

function validateYear(value: unknown, label: string): void {
  if (value === undefined || value === null) {
    return;
  }

  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < -2147483648 ||
    value > 2147483647
  ) {
    throw new ValidationError({
      message: `Ano ${label} do agente é inválido.`,
      action: "Informe um ano inteiro válido ou deixe o campo vazio.",
    });
  }
}

function normalizeAlternativeNames(names: string[]): string[] {
  return names.map((name) => name.trim());
}

function validateAgentId(agentId: string): void {
  if (
    typeof agentId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      agentId,
    )
  ) {
    throw new ValidationError({
      message: "Identificador do agente é inválido.",
      action: "Informe um identificador válido para o agente.",
    });
  }
}

function agentNotFound(): NotFoundError {
  return new NotFoundError({
    message: "Agente não encontrado.",
    action: "Verifique se o identificador do agente está correto.",
  });
}

const agent = {
  create,
  findOneById,
  findAll,
  update,
  softDelete,
};

export default agent;
