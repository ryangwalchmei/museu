import type { Client } from "pg";
import auditEvent, { type AuditContext } from "models/audit-event";
import database from "infra/database";
import { ConflictError, NotFoundError, ValidationError } from "infra/errors";

export const LOCATION_TYPES = [
  "building",
  "floor",
  "room",
  "area",
  "cabinet",
  "shelf",
  "drawer",
  "box",
  "display_case",
  "external",
  "other",
] as const;

export type LocationType = (typeof LOCATION_TYPES)[number];

export interface Location {
  id: string;
  parent_id: string | null;
  code: string;
  name: string;
  location_type: LocationType;
  description: string | null;
  address: string | null;
  access_notes: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  deleted_by: string | null;
}

export interface CreateLocationInput {
  parent_id?: string | null;
  code: string;
  name: string;
  location_type: LocationType;
  description?: string | null;
  address?: string | null;
  access_notes?: string | null;
  is_active?: boolean;
}

export type UpdateLocationInput = Partial<CreateLocationInput>;
export interface FindAllLocationsOptions {
  includeInactive?: boolean;
}
export interface LocationTree extends Location {
  children: LocationTree[];
}

async function create(
  input: CreateLocationInput,
  context: AuditContext = { actor_type: "system" },
): Promise<Location> {
  await validateLocation(input);
  const result = await auditEvent.runMutation<Location>(
    "locations",
    "create",
    context,
    {
      text: `
      INSERT INTO
        locations (parent_id, code, name, location_type, description, address, access_notes, is_active)
      VALUES
        ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING
        *
      ;
    `,
      values: [
        input.parent_id ?? null,
        input.code.trim().toUpperCase(),
        input.name.trim(),
        input.location_type,
        input.description?.trim() ?? null,
        input.address?.trim() ?? null,
        input.access_notes?.trim() ?? null,
        input.is_active ?? true,
      ],
    },
  );
  return result.rows[0];
}

async function findOneById(locationId: string): Promise<Location | undefined> {
  validateLocationId(locationId);
  const result = await database.query<Location>({
    text: `
      SELECT *
      FROM locations
      WHERE id = $1 AND deleted_at IS NULL
      ;
    `,
    values: [locationId],
  });
  return result.rows[0];
}

async function findOneByCode(
  locationCode: string,
): Promise<Location | undefined> {
  const result = await database.query<Location>({
    text: `
      SELECT *
      FROM locations
      WHERE code = $1
      ;
    `,
    values: [locationCode.trim().toUpperCase()],
  });
  return result.rows[0];
}

async function findAll(
  options: FindAllLocationsOptions = {},
): Promise<Location[]> {
  const result = await database.query<Location>({
    text: `
      SELECT *
      FROM locations
      WHERE deleted_at IS NULL
        AND ($1::boolean = TRUE OR is_active = TRUE)
      ORDER BY created_at DESC, updated_at DESC, id DESC
      ;
    `,
    values: [options.includeInactive ?? false],
  });
  return result.rows;
}

async function findAllRoots(
  options: FindAllLocationsOptions = {},
): Promise<Location[]> {
  const result = await database.query<Location>({
    text: `
      SELECT *
      FROM locations
      WHERE parent_id IS NULL AND deleted_at IS NULL
        AND ($1::boolean = TRUE OR is_active = TRUE)
      ORDER BY name ASC, id ASC
      ;
    `,
    values: [options.includeInactive ?? false],
  });
  return result.rows;
}

async function findAllByParentId(
  parentId: string,
  options: FindAllLocationsOptions = {},
): Promise<Location[]> {
  validateLocationId(parentId);
  const result = await database.query<Location>({
    text: `
      SELECT *
      FROM locations
      WHERE parent_id = $1 AND deleted_at IS NULL
        AND ($2::boolean = TRUE OR is_active = TRUE)
      ORDER BY name ASC, id ASC
      ;
    `,
    values: [parentId, options.includeInactive ?? false],
  });
  return result.rows;
}

async function findTree(
  options: FindAllLocationsOptions = {},
): Promise<LocationTree[]> {
  const locations = await findAll(options);
  const locationMap = new Map<string, LocationTree>();
  const roots: LocationTree[] = [];
  for (const item of locations)
    locationMap.set(item.id, { ...item, children: [] });
  for (const item of locationMap.values()) {
    if (item.parent_id === null) roots.push(item);
    else locationMap.get(item.parent_id)?.children.push(item);
  }
  return roots;
}

async function update(
  locationId: string,
  input: UpdateLocationInput,
  context: AuditContext = { actor_type: "system" },
): Promise<Location> {
  validateLocationId(locationId);
  const found = await findOneById(locationId);
  if (!found) throw locationNotFound();
  await validateLocation(input, found.id);
  const fields: string[] = [];
  const values: unknown[] = [locationId];
  function add(field: keyof CreateLocationInput, value: unknown) {
    values.push(value);
    fields.push(`${field} = $${values.length}`);
  }
  if (input.parent_id !== undefined) add("parent_id", input.parent_id);
  if (input.code !== undefined) add("code", input.code.trim().toUpperCase());
  if (input.name !== undefined) add("name", input.name.trim());
  if (input.location_type !== undefined)
    add("location_type", input.location_type);
  if (input.description !== undefined)
    add("description", input.description?.trim() ?? null);
  if (input.address !== undefined)
    add("address", input.address?.trim() ?? null);
  if (input.access_notes !== undefined)
    add("access_notes", input.access_notes?.trim() ?? null);
  if (input.is_active !== undefined) add("is_active", input.is_active);
  fields.push("updated_at = now()");
  const result = await auditEvent.runMutation<Location>(
    "locations",
    "update",
    context,
    {
      text: `
      UPDATE locations
      SET ${fields.join(",\n        ")}
      WHERE id = $1 AND deleted_at IS NULL
      RETURNING *
      ;
    `,
      values,
    },
    locationId,
  );
  if (!result.rows[0]) throw locationNotFound();
  return result.rows[0];
}

async function softDelete(
  locationId: string,
  userId: string,
  context: AuditContext = { actor_type: "system" },
): Promise<Location> {
  validateLocationId(locationId);
  const client = await database.getNewClient();
  try {
    await client.query("BEGIN");
    const current = (
      await client.query<Location>(
        "SELECT * FROM locations WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",
        [locationId],
      )
    ).rows[0];
    if (!current) throw locationNotFound();
    await validateLocationDependencies(locationId, client);
    const occupied = await client.query(
      `SELECT 1 FROM item_movements movement
      WHERE movement.to_location_id=$1 AND movement.voided_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM item_movements newer WHERE newer.item_id=movement.item_id
        AND newer.voided_at IS NULL AND newer.sequence_number>movement.sequence_number) LIMIT 1`,
      [locationId],
    );
    if (occupied.rows.length)
      throw new ConflictError({
        message: "A localização possui itens do acervo.",
        action:
          "Registre a movimentação dos itens para outro local antes de excluir esta localização.",
      });
    const result = await client.query<Location>(
      "UPDATE locations SET is_active=false,deleted_at=now(),deleted_by=$2,updated_at=now() WHERE id=$1 RETURNING *",
      [locationId, userId],
    );
    await auditEvent.record(
      client,
      {
        entity_type: "locations",
        entity_id: locationId,
        action: "soft_delete",
        before_data: current,
        after_data: result.rows[0],
      },
      context,
    );
    await client.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    await client.end();
  }
}

async function validateLocation(
  input: UpdateLocationInput,
  locationId?: string,
): Promise<void> {
  const isUpdate = locationId !== undefined;
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ValidationError({
      message: "Dados da localização são inválidos.",
      action: "Informe dados válidos para a localização.",
    });
  }
  if (
    isUpdate &&
    [
      input.parent_id,
      input.code,
      input.name,
      input.location_type,
      input.description,
      input.address,
      input.access_notes,
      input.is_active,
    ].every((value) => value === undefined)
  ) {
    throw new ValidationError({
      message: "Nenhum dado foi enviado para atualização.",
      action: "Preencha os campos requeridos e tente novamente.",
    });
  }
  if (!isUpdate || input.code !== undefined) {
    if (typeof input.code !== "string" || !input.code.trim()) {
      throw new ValidationError({
        message: "Código da localização é obrigatório.",
        action: "Insira um código para a localização.",
      });
    }
    const code = input.code.trim().toUpperCase();
    if (code.length > 30) {
      throw new ValidationError({
        message: "Código da localização não pode ter mais de 30 caracteres.",
        action: "Reduza o tamanho do código da localização.",
      });
    }
    if (!/^[A-Z0-9-]+$/.test(code)) {
      throw new ValidationError({
        message: "Código da localização possui caracteres inválidos.",
        action: "Utilize apenas letras, números e hífens.",
      });
    }
    const existing = await findOneByCode(code);
    if (existing && existing.id !== locationId) {
      throw new ValidationError({
        message: "O código informado já está em uso.",
        action: "Insira um código diferente para a localização.",
      });
    }
  }
  if (!isUpdate || input.name !== undefined) {
    if (typeof input.name !== "string" || !input.name.trim()) {
      throw new ValidationError({
        message: "Nome da localização é obrigatório.",
        action: "Insira um nome válido para a localização.",
      });
    }
    if (input.name.trim().length > 150) {
      throw new ValidationError({
        message: "Nome da localização não pode ter mais de 150 caracteres.",
        action: "Reduza o tamanho do nome da localização.",
      });
    }
  }
  if (!isUpdate || input.location_type !== undefined) {
    if (
      typeof input.location_type !== "string" ||
      !input.location_type.trim()
    ) {
      throw new ValidationError({
        message: "Tipo da localização é obrigatório.",
        action: "Informe um tipo para a localização.",
      });
    }
    if (!LOCATION_TYPES.includes(input.location_type)) {
      throw new ValidationError({
        message: "Tipo da localização é inválido.",
        action: "Selecione um tipo de localização válido.",
      });
    }
  }
  validateOptionalText(input.description, "Descrição", 1000);
  validateOptionalText(input.address, "Endereço", 500);
  validateOptionalText(input.access_notes, "Observações de acesso", 2000);
  if (input.is_active !== undefined && typeof input.is_active !== "boolean") {
    throw new ValidationError({
      message: "Status da localização é inválido.",
      action: "Informe um valor booleano para o status da localização.",
    });
  }
  if (input.parent_id !== undefined && input.parent_id !== null) {
    const parentId = input.parent_id;
    if (typeof parentId !== "string" || !isValidUUID(parentId)) {
      throw new ValidationError({
        message: "Identificador da localização pai é inválido.",
        action: "Informe um identificador válido para a localização pai.",
      });
    }
    if (
      locationId !== undefined &&
      parentId.toLowerCase() === locationId.toLowerCase()
    ) {
      throw new ValidationError({
        message: "Uma localização não pode ser sua própria localização pai.",
        action: "Selecione outra localização pai.",
      });
    }
    const parent = await findOneById(parentId);
    if (!parent)
      throw new ValidationError({
        message: "Localização pai não encontrada.",
        action: "Selecione uma localização pai existente.",
      });
    if (!parent.is_active)
      throw new ValidationError({
        message: "A localização pai está inativa.",
        action: "Selecione uma localização pai ativa.",
      });
    if (
      locationId !== undefined &&
      (await hasCircularHierarchy(locationId, parentId))
    ) {
      throw new ValidationError({
        message: "Referência hierárquica circular detectada.",
        action:
          "Selecione uma localização pai que não seja descendente da localização atual.",
      });
    }
  }
}

function validateOptionalText(
  value: unknown,
  fieldName: string,
  maxLength: number,
): void {
  if (value === undefined || value === null) return;
  if (typeof value !== "string" || !value.trim()) {
    throw new ValidationError({
      message: `Campo "${fieldName}" da localização é inválido.`,
      action: "Informe um texto válido ou não preencha esse campo.",
    });
  }
  if (value.trim().length > maxLength) {
    throw new ValidationError({
      message: `Campo "${fieldName}" da localização não pode ter mais de ${maxLength} caracteres.`,
      action: `Reduza o tamanho do campo "${fieldName}".`,
    });
  }
}

function isValidUUID(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function validateLocationId(locationId: string): void {
  if (typeof locationId !== "string" || !isValidUUID(locationId)) {
    throw new ValidationError({
      message: "Identificador da localização é inválido.",
      action: "Informe um identificador válido para a localização.",
    });
  }
}

function locationNotFound(): NotFoundError {
  return new NotFoundError({
    message: "Localização não encontrada.",
    action: "Verifique se o identificador da localização está correto.",
  });
}

async function hasCircularHierarchy(
  locationId: string,
  parentId: string,
): Promise<boolean> {
  const result = await database.query<{ has_circular_hierarchy: boolean }>({
    text: `
      WITH RECURSIVE ancestors AS (
        SELECT id, parent_id FROM locations WHERE id = $2
        UNION
        SELECT locations.id, locations.parent_id
        FROM locations
        INNER JOIN ancestors ON locations.id = ancestors.parent_id
      )
      SELECT EXISTS (
        SELECT 1 FROM ancestors WHERE id = $1
      ) AS has_circular_hierarchy
      ;
    `,
    values: [locationId, parentId],
  });
  return result.rows[0].has_circular_hierarchy;
}

async function validateLocationDependencies(
  locationId: string,
  client: Client,
): Promise<void> {
  const result = await client.query<{ has_children: boolean }>({
    text: `
      WITH RECURSIVE descendants AS (
        SELECT id, is_active FROM locations
        WHERE parent_id = $1 AND deleted_at IS NULL
        UNION
        SELECT locations.id, locations.is_active
        FROM locations
        INNER JOIN descendants ON locations.parent_id = descendants.id
        WHERE locations.deleted_at IS NULL
      )
      SELECT EXISTS (
        SELECT 1 FROM descendants WHERE is_active = TRUE
      ) AS has_children
      ;
    `,
    values: [locationId],
  });
  if (result.rows[0].has_children) {
    throw new ConflictError({
      message: "A localização possui sublocais ativos.",
      action:
        "Desative ou transfira os sublocais ativos antes de excluir esta localização.",
    });
  }
}

const location = {
  create,
  findOneById,
  findOneByCode,
  findAll,
  findAllRoots,
  findAllByParentId,
  findTree,
  update,
  softDelete,
};
export default location;
