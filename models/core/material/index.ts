import auditEvent, { type AuditContext } from "models/audit-event";
import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";

export interface Material {
  id: string;
  name: string;
  description: string | null;
  reference_uri: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  deleted_by: string | null;
}

export interface CreateMaterialInput {
  name: string;
  description?: string | null;
  reference_uri?: string | null;
  is_active?: boolean;
}

export type UpdateMaterialInput = Partial<CreateMaterialInput>;

export interface FindAllMaterialsOptions {
  includeInactive?: boolean;
  search?: string;
}

async function create(
  materialInputValues: CreateMaterialInput,
  context: AuditContext = { actor_type: "system" },
) {
  validateMaterial(materialInputValues);
  await validateUniqueName(materialInputValues.name);

  const newMaterial = await runInsertQuery(materialInputValues);
  return newMaterial;

  async function runInsertQuery(materialInputValues: CreateMaterialInput) {
    const results = await auditEvent.runMutation<Material>(
      "materials",
      "create",
      context,
      {
        text: `
        INSERT INTO
          materials (name, description, reference_uri, is_active)
        VALUES
          ($1, $2, $3, $4)
        RETURNING
          *
        ;`,
        values: [
          materialInputValues.name.trim(),
          materialInputValues.description?.trim() ?? null,
          materialInputValues.reference_uri?.trim() ?? null,
          materialInputValues.is_active ?? true,
        ],
      },
    );

    return results.rows[0];
  }
}

async function findOneById(id: Material["id"]) {
  validateMaterialId(id);

  const materialFound = await runSelectQuery(id);
  return materialFound;

  async function runSelectQuery(id: Material["id"]) {
    const results = await database.query<Material>({
      text: `
        SELECT
          *
        FROM
          materials
        WHERE
          id = $1
          AND deleted_at IS NULL
        LIMIT
          1
        ;`,
      values: [id],
    });

    if (!results.rows[0]) {
      throw new NotFoundError({
        message: "Material não encontrado.",
        action: "Verifique se o identificador do material está correto.",
      });
    }

    return results.rows[0];
  }
}

// Includes deleted records because their names remain reserved.
async function findOneByName(name: CreateMaterialInput["name"]) {
  const materialFound = await runSelectQuery(name);
  return materialFound;

  async function runSelectQuery(name: CreateMaterialInput["name"]) {
    const results = await database.query<Material>({
      text: `
        SELECT
          *
        FROM
          materials
        WHERE
          lower(trim(name)) = lower(trim($1::text))
        LIMIT
          1
        ;`,
      values: [name.trim()],
    });

    if (!results.rows[0]) {
      throw new NotFoundError({
        message: "O nome informado não foi encontrado no sistema.",
        action: "Verifique se o nome está digitado corretamente.",
      });
    }

    return results.rows[0];
  }
}

async function listAll(options: FindAllMaterialsOptions = {}) {
  if (
    options.includeInactive !== undefined &&
    typeof options.includeInactive !== "boolean"
  ) {
    throw new ValidationError({
      message: "Filtro de status dos materiais é inválido.",
      action: "Informe um valor booleano para o filtro de status.",
    });
  }

  if (options.search !== undefined && typeof options.search !== "string") {
    throw new ValidationError({
      message: "Pesquisa de materiais é inválida.",
      action: "Informe um texto válido para pesquisa.",
    });
  }

  const allMaterials = await runSelectAllQuery();
  return allMaterials;

  async function runSelectAllQuery() {
    const results = await database.query<Material>({
      text: `
        SELECT
          *
        FROM
          materials
        WHERE
          deleted_at IS NULL
          AND ($1::boolean = TRUE OR is_active = TRUE)
          AND (
            $2::text IS NULL
            OR strpos(lower(name), lower($2::text)) > 0
          )
        ORDER BY
          created_at DESC, updated_at DESC, id DESC
        ;`,
      values: [
        options.includeInactive ?? false,
        options.search?.trim() || null,
      ],
    });

    return results.rows;
  }
}

async function update(
  id: Material["id"],
  materialInputValues: UpdateMaterialInput,
  context: AuditContext = { actor_type: "system" },
) {
  const currentMaterial = await findOneById(id);
  validateMaterial(materialInputValues, currentMaterial.id);

  if (materialInputValues.name !== undefined) {
    await validateUniqueName(materialInputValues.name, currentMaterial.id);
  }

  const updatedMaterial = await runUpdateQuery(
    currentMaterial.id,
    materialInputValues,
  );
  return updatedMaterial;

  async function runUpdateQuery(
    id: Material["id"],
    materialInputValues: UpdateMaterialInput,
  ) {
    const results = await auditEvent.runMutation<Material>(
      "materials",
      "update",
      context,
      {
        text: `
        UPDATE
          materials
        SET
          name = CASE WHEN $2::boolean THEN $3::varchar ELSE name END,
          description = CASE WHEN $4::boolean THEN $5::text ELSE description END,
          reference_uri = CASE WHEN $6::boolean THEN $7::text ELSE reference_uri END,
          is_active = CASE WHEN $8::boolean THEN $9::boolean ELSE is_active END,
          updated_at = now()
        WHERE
          id = $1
          AND deleted_at IS NULL
        RETURNING
          *
        ;`,
        values: [
          id,
          materialInputValues.name !== undefined,
          materialInputValues.name?.trim() ?? null,
          materialInputValues.description !== undefined,
          materialInputValues.description?.trim() ?? null,
          materialInputValues.reference_uri !== undefined,
          materialInputValues.reference_uri?.trim() ?? null,
          materialInputValues.is_active !== undefined,
          materialInputValues.is_active ?? null,
        ],
      },
      id,
    );

    if (!results.rows[0]) {
      throw new NotFoundError({
        message: "Material não encontrado.",
        action: "Verifique se o identificador do material está correto.",
      });
    }

    return results.rows[0];
  }
}

async function softDelete(
  id: Material["id"],
  userId: string,
  context: AuditContext = { actor_type: "system" },
) {
  validateMaterialId(id);

  const deletedMaterial = await runUpdateQuery(id, userId);
  return deletedMaterial;

  async function runUpdateQuery(id: Material["id"], userId: string) {
    // TODO: protect against existing item_materials links when implemented.
    const results = await auditEvent.runMutation<Material>(
      "materials",
      "soft_delete",
      context,
      {
        text: `
        UPDATE
          materials
        SET
          is_active = false,
          deleted_at = now(),
          deleted_by = $2,
          updated_at = now()
        WHERE
          id = $1
          AND deleted_at IS NULL
        RETURNING
          *
        ;`,
        values: [id, userId],
      },
      id,
    );

    if (!results.rows[0]) {
      throw new NotFoundError({
        message: "Material não encontrado.",
        action: "Verifique se o identificador do material está correto.",
      });
    }

    return results.rows[0];
  }
}

async function validateUniqueName(
  name: CreateMaterialInput["name"],
  id?: Material["id"],
) {
  const results = await database.query<{ id: string }>({
    text: `
      SELECT
        id
      FROM
        materials
      WHERE
        lower(trim(name)) = lower(trim($1::text))
        AND ($2::uuid IS NULL OR id <> $2::uuid)
      LIMIT
        1
      ;`,
    values: [name.trim(), id ?? null],
  });

  if (results.rows.length > 0) {
    throw new ValidationError({
      message: "O nome informado já está em uso.",
      action: "Insira um nome diferente para o material.",
    });
  }
}

function validateMaterial(
  input: UpdateMaterialInput,
  materialId?: string,
): void {
  const isUpdate = materialId !== undefined;

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError({
      message: "Dados do material são inválidos.",
      action: "Informe dados válidos para o material.",
    });
  }

  if (
    isUpdate &&
    [input.name, input.description, input.reference_uri, input.is_active].every(
      (value) => value === undefined,
    )
  ) {
    throw new ValidationError({
      message: "Nenhum dado foi enviado para atualização.",
      action: "Preencha os campos requeridos e tente novamente.",
    });
  }

  if (!isUpdate || input.name !== undefined) {
    if (typeof input.name !== "string" || !input.name.trim()) {
      throw new ValidationError({
        message: "Nome do material é obrigatório.",
        action: "Insira um nome válido para o material.",
      });
    }

    if (input.name.trim().length > 255) {
      throw new ValidationError({
        message: "Nome do material não pode ter mais de 255 caracteres.",
        action: "Reduza o tamanho do nome do material.",
      });
    }
  }

  if (input.description !== undefined && input.description !== null) {
    if (typeof input.description !== "string" || !input.description.trim()) {
      throw new ValidationError({
        message: "Descrição do material é inválida.",
        action: "Insira uma descrição válida ou deixe o campo vazio.",
      });
    }

    if (input.description.trim().length > 2000) {
      throw new ValidationError({
        message: "Descrição do material não pode ter mais de 2000 caracteres.",
        action: "Reduza o tamanho da descrição do material.",
      });
    }
  }

  if (input.reference_uri !== undefined && input.reference_uri !== null) {
    if (
      typeof input.reference_uri !== "string" ||
      !input.reference_uri.trim()
    ) {
      throw new ValidationError({
        message: "URI de referência do material é inválida.",
        action: "Informe uma URL HTTP ou HTTPS válida.",
      });
    }

    const uri = input.reference_uri.trim();

    if (uri.length > 2048) {
      throw new ValidationError({
        message:
          "URI de referência do material não pode ter mais de 2048 caracteres.",
        action: "Reduza o tamanho da URI de referência do material.",
      });
    }

    try {
      const url = new URL(uri);

      if (
        !/^https?:\/\//i.test(uri) ||
        !["http:", "https:"].includes(url.protocol) ||
        !url.hostname ||
        url.username ||
        url.password ||
        /\s/.test(uri)
      ) {
        throw new ValidationError({
          message: "URI de referência do material é inválida.",
          action: "Informe uma URL HTTP ou HTTPS válida.",
        });
      }
    } catch {
      throw new ValidationError({
        message: "URI de referência do material é inválida.",
        action: "Informe uma URL HTTP ou HTTPS válida.",
      });
    }
  }

  if (input.is_active !== undefined && typeof input.is_active !== "boolean") {
    throw new ValidationError({
      message: "Status do material é inválido.",
      action: "Informe um valor booleano para o status do material.",
    });
  }
}

function validateMaterialId(materialId: string): void {
  if (
    typeof materialId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      materialId,
    )
  ) {
    throw new ValidationError({
      message: "Identificador do material é inválido.",
      action: "Informe um identificador válido para o material.",
    });
  }
}

const material = {
  create,
  findOneById,
  findOneByName,
  listAll,
  findAll: listAll,
  update,
  softDelete,
};

export default material;
