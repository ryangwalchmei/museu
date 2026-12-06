import auditEvent, { type AuditContext } from "models/audit-event";
import database from "infra/database";
import { ConflictError, NotFoundError, ValidationError } from "infra/errors";

export interface Category {
  id: string;
  parent_id: string | null;
  code: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  deleted_by: string | null;
}

export interface CreateCategoryInput {
  parent_id?: string | null;
  code: string;
  name: string;
  description?: string | null;
  is_active?: boolean;
}

export interface FindAllCategoriesOptions {
  includeInactive?: boolean;
}

export interface FindAllCategoriesByParentIdOptions {
  includeInactive?: boolean;
}

export interface CategoryTree extends Category {
  children: CategoryTree[];
}

export type UpdateCategoryInput = Partial<CreateCategoryInput>;

async function create(
  categoryInputValues: CreateCategoryInput,
  context: AuditContext = { actor_type: "system" },
) {
  await validateCategory(categoryInputValues);

  const category = await auditEvent.runMutation<Category>(
    "categories",
    "create",
    context,
    {
      text: `
      INSERT INTO
        categories (
          parent_id,
          code,
          name,
          description,
          is_active
        )
      VALUES
        ($1, $2, $3, $4, $5)
      RETURNING
        *
      ;
    `,
      values: [
        categoryInputValues.parent_id ?? null,
        categoryInputValues.code.trim().toUpperCase(),
        categoryInputValues.name.trim(),
        categoryInputValues.description?.trim() ?? null,
        categoryInputValues.is_active ?? true,
      ],
    },
  );

  return category.rows[0];

  async function validateCategory(categoryInputValues: CreateCategoryInput) {
    // CODE

    if (
      typeof categoryInputValues.code !== "string" ||
      !categoryInputValues.code.trim()
    ) {
      throw new ValidationError({
        message: "Código da categoria é obrigatório.",
        action: "Insira um código para a categoria.",
      });
    }

    if (categoryInputValues.code.trim().length > 30) {
      throw new ValidationError({
        message: "Código da categoria não pode ter mais de 30 caracteres.",
        action: "Reduza o tamanho do código da categoria.",
      });
    }

    if (!/^[A-Z0-9-]+$/.test(categoryInputValues.code.trim().toUpperCase())) {
      throw new ValidationError({
        message: "Código da categoria possui caracteres inválidos.",
        action: "Utilize apenas letras, números e hífens.",
      });
    }

    // NAME

    if (
      typeof categoryInputValues.name !== "string" ||
      !categoryInputValues.name.trim()
    ) {
      throw new ValidationError({
        message: "Nome da categoria é obrigatório.",
        action: "Insira um nome válido para a categoria.",
      });
    }

    if (categoryInputValues.name.trim().length > 150) {
      throw new ValidationError({
        message: "Nome da categoria não pode ter mais de 150 caracteres.",
        action: "Reduza o tamanho do nome da categoria.",
      });
    }

    // DESCRIPTION

    if (
      categoryInputValues.description !== undefined &&
      categoryInputValues.description !== null
    ) {
      if (
        typeof categoryInputValues.description !== "string" ||
        !categoryInputValues.description.trim()
      ) {
        throw new ValidationError({
          message: "Descrição da categoria é inválida.",
          action: "Insira uma descrição válida ou deixe o campo vazio.",
        });
      }

      if (categoryInputValues.description.trim().length > 1000) {
        throw new ValidationError({
          message:
            "Descrição da categoria não pode ter mais de 1000 caracteres.",
          action: "Reduza o tamanho da descrição da categoria.",
        });
      }
    }

    // IS_ACTIVE

    if (
      categoryInputValues.is_active !== undefined &&
      typeof categoryInputValues.is_active !== "boolean"
    ) {
      throw new ValidationError({
        message: "Status da categoria é inválido.",
        action: "Informe um valor booleano para o status da categoria.",
      });
    }

    // PARENT_ID

    if (
      categoryInputValues.parent_id !== undefined &&
      categoryInputValues.parent_id !== null
    ) {
      const parentId = categoryInputValues.parent_id;

      if (
        typeof parentId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          parentId,
        )
      ) {
        throw new ValidationError({
          message: "Identificador da categoria pai é inválido.",
          action: "Informe um identificador válido para a categoria pai.",
        });
      }

      const parentCategory = await findOneById(parentId);

      if (!parentCategory) {
        throw new ValidationError({
          message: "Categoria pai não encontrada.",
          action: "Selecione uma categoria pai existente.",
        });
      }

      if (!parentCategory.is_active) {
        throw new ValidationError({
          message: "A categoria pai está inativa.",
          action: "Selecione uma categoria pai ativa.",
        });
      }
    }

    // UNIQUE CODE

    const existingCategory = await findOneByCode(
      categoryInputValues.code.trim().toUpperCase(),
    );

    if (existingCategory) {
      throw new ValidationError({
        message: "O código informado já está em uso.",
        action: "Insira um código diferente para a categoria.",
      });
    }
  }
}

async function findOneById(categoryId: string): Promise<Category | undefined> {
  const categories = await database.query<Category>({
    text: `
      SELECT
        *
      FROM
        categories
      WHERE
        id = $1
        AND deleted_at IS NULL
      ;
    `,
    values: [categoryId],
  });

  return categories.rows[0];
}

async function findOneByCode(
  categoryCode: string,
): Promise<Category | undefined> {
  const categories = await database.query<Category>({
    text: `
      SELECT
        *
      FROM
        categories
      WHERE
        code = $1
      ;
    `,
    values: [categoryCode.trim().toUpperCase()],
  });

  return categories.rows[0];
}

async function findAll(
  options: FindAllCategoriesOptions = {},
): Promise<Category[]> {
  const categories = await database.query<Category>({
    text: `
      SELECT
        *
      FROM
        categories
      WHERE
        deleted_at IS NULL
        AND (
          $1::boolean = TRUE
          OR is_active = TRUE
        )
      ORDER BY
        created_at DESC,
        updated_at DESC,
        id DESC
      ;
    `,
    values: [options.includeInactive ?? false],
  });

  return categories.rows;
}

async function findAllRoots(
  options: FindAllCategoriesOptions = {},
): Promise<Category[]> {
  const categories = await database.query<Category>({
    text: `
      SELECT
        *
      FROM
        categories
      WHERE
        parent_id IS NULL
        AND deleted_at IS NULL
        AND (
          $1::boolean = TRUE
          OR is_active = TRUE
        )
      ORDER BY
        name ASC,
        id ASC
      ;
    `,
    values: [options.includeInactive ?? false],
  });

  return categories.rows;
}

async function findAllByParentId(
  parentId: string,
  options: FindAllCategoriesByParentIdOptions = {},
): Promise<Category[]> {
  const categories = await database.query<Category>({
    text: `
      SELECT
        *
      FROM
        categories
      WHERE
        parent_id = $1
        AND deleted_at IS NULL
        AND (
          $2::boolean = TRUE
          OR is_active = TRUE
        )
      ORDER BY
        name ASC,
        id ASC
      ;
    `,
    values: [parentId, options.includeInactive ?? false],
  });

  return categories.rows;
}

async function findTree(
  options: FindAllCategoriesOptions = {},
): Promise<CategoryTree[]> {
  const categories = await findAll(options);

  const categoryMap = new Map<string, CategoryTree>();
  const rootCategories: CategoryTree[] = [];

  for (const category of categories) {
    categoryMap.set(category.id, {
      ...category,
      children: [],
    });
  }

  for (const category of categoryMap.values()) {
    if (category.parent_id === null) {
      rootCategories.push(category);
      continue;
    }

    const parentCategory = categoryMap.get(category.parent_id);

    if (parentCategory) {
      parentCategory.children.push(category);
    }
  }

  return rootCategories;
}

async function update(
  categoryId: string,
  categoryInputValues: UpdateCategoryInput,
  context: AuditContext = { actor_type: "system" },
): Promise<Category> {
  if (typeof categoryId !== "string" || !isValidUUID(categoryId)) {
    throw new ValidationError({
      message: "Identificador da categoria é inválido.",
      action: "Informe um identificador válido para a categoria.",
    });
  }

  const categoryFound = await findOneById(categoryId);

  if (!categoryFound) {
    throw new NotFoundError({
      message: "Categoria não encontrada.",
      action: "Verifique se o identificador da categoria está correto.",
    });
  }

  await validateCategory(categoryInputValues);

  const fields: string[] = [];
  const values: unknown[] = [categoryId];

  if (categoryInputValues.parent_id !== undefined) {
    values.push(categoryInputValues.parent_id);
    fields.push(`parent_id = $${values.length}`);
  }

  if (categoryInputValues.code !== undefined) {
    values.push(categoryInputValues.code.trim().toUpperCase());
    fields.push(`code = $${values.length}`);
  }

  if (categoryInputValues.name !== undefined) {
    values.push(categoryInputValues.name.trim());
    fields.push(`name = $${values.length}`);
  }

  if (categoryInputValues.description !== undefined) {
    values.push(categoryInputValues.description?.trim() ?? null);
    fields.push(`description = $${values.length}`);
  }

  if (categoryInputValues.is_active !== undefined) {
    values.push(categoryInputValues.is_active);
    fields.push(`is_active = $${values.length}`);
  }

  fields.push("updated_at = now()");

  const categoryUpdated = await auditEvent.runMutation<Category>(
    "categories",
    "update",
    context,
    {
      text: `
      UPDATE
        categories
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
    categoryId,
  );

  if (!categoryUpdated.rows[0]) {
    throw new NotFoundError({
      message: "Categoria não encontrada.",
      action: "Verifique se o identificador da categoria está correto.",
    });
  }

  return categoryUpdated.rows[0];

  async function validateCategory(categoryInputValues: UpdateCategoryInput) {
    // EMPTY INPUT

    if (
      !categoryInputValues ||
      typeof categoryInputValues !== "object" ||
      Array.isArray(categoryInputValues) ||
      [
        categoryInputValues.parent_id,
        categoryInputValues.code,
        categoryInputValues.name,
        categoryInputValues.description,
        categoryInputValues.is_active,
      ].every((value) => value === undefined)
    ) {
      throw new ValidationError({
        message: "Nenhum campo foi informado para atualização.",
        action: "Informe pelo menos um campo para atualizar a categoria.",
      });
    }

    // CODE

    if (categoryInputValues.code !== undefined) {
      if (
        typeof categoryInputValues.code !== "string" ||
        !categoryInputValues.code.trim()
      ) {
        throw new ValidationError({
          message: "Código da categoria é obrigatório.",
          action: "Insira um código para a categoria.",
        });
      }

      const normalizedCode = categoryInputValues.code.trim().toUpperCase();

      if (normalizedCode.length > 30) {
        throw new ValidationError({
          message: "Código da categoria não pode ter mais de 30 caracteres.",
          action: "Reduza o tamanho do código da categoria.",
        });
      }

      if (!/^[A-Z0-9-]+$/.test(normalizedCode)) {
        throw new ValidationError({
          message: "Código da categoria possui caracteres inválidos.",
          action: "Utilize apenas letras, números e hífens.",
        });
      }

      const existingCategory = await findOneByCode(normalizedCode);

      if (existingCategory && existingCategory.id !== categoryFound!.id) {
        throw new ValidationError({
          message: "O código informado já está em uso.",
          action: "Insira um código diferente para a categoria.",
        });
      }
    }

    // NAME

    if (categoryInputValues.name !== undefined) {
      if (
        typeof categoryInputValues.name !== "string" ||
        !categoryInputValues.name.trim()
      ) {
        throw new ValidationError({
          message: "Nome da categoria é obrigatório.",
          action: "Insira um nome válido para a categoria.",
        });
      }

      if (categoryInputValues.name.trim().length > 150) {
        throw new ValidationError({
          message: "Nome da categoria não pode ter mais de 150 caracteres.",
          action: "Reduza o tamanho do nome da categoria.",
        });
      }
    }

    // DESCRIPTION

    if (
      categoryInputValues.description !== undefined &&
      categoryInputValues.description !== null
    ) {
      if (
        typeof categoryInputValues.description !== "string" ||
        !categoryInputValues.description.trim()
      ) {
        throw new ValidationError({
          message: "Descrição da categoria é inválida.",
          action: "Insira uma descrição válida ou deixe o campo vazio.",
        });
      }

      if (categoryInputValues.description.trim().length > 1000) {
        throw new ValidationError({
          message:
            "Descrição da categoria não pode ter mais de 1000 caracteres.",
          action: "Reduza o tamanho da descrição da categoria.",
        });
      }
    }

    // IS_ACTIVE

    if (
      categoryInputValues.is_active !== undefined &&
      typeof categoryInputValues.is_active !== "boolean"
    ) {
      throw new ValidationError({
        message: "Status da categoria é inválido.",
        action: "Informe um valor booleano para o status da categoria.",
      });
    }

    // PARENT_ID

    if (
      categoryInputValues.parent_id !== undefined &&
      categoryInputValues.parent_id !== null
    ) {
      const parentId = categoryInputValues.parent_id;

      if (typeof parentId !== "string" || !isValidUUID(parentId)) {
        throw new ValidationError({
          message: "Identificador da categoria pai é inválido.",
          action: "Informe um identificador válido para a categoria pai.",
        });
      }

      if (parentId.toLowerCase() === categoryId.toLowerCase()) {
        throw new ValidationError({
          message: "Uma categoria não pode ser sua própria categoria pai.",
          action: "Selecione outra categoria pai.",
        });
      }

      const parentCategory = await findOneById(parentId);

      if (!parentCategory) {
        throw new ValidationError({
          message: "Categoria pai não encontrada.",
          action: "Selecione uma categoria pai existente.",
        });
      }

      if (!parentCategory.is_active) {
        throw new ValidationError({
          message: "A categoria pai está inativa.",
          action: "Selecione uma categoria pai ativa.",
        });
      }

      const circularHierarchy = await hasCircularHierarchy(
        categoryId,
        parentId,
      );

      if (circularHierarchy) {
        throw new ValidationError({
          message: "Referência hierárquica circular detectada.",
          action:
            "Selecione uma categoria pai que não seja descendente da categoria atual.",
        });
      }
    }
  }
}

function isValidUUID(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

async function hasCircularHierarchy(
  categoryId: string,
  parentId: string,
): Promise<boolean> {
  const result = await database.query<{
    has_circular_hierarchy: boolean;
  }>({
    text: `
      WITH RECURSIVE ancestors AS (
        SELECT
          id,
          parent_id
        FROM
          categories
        WHERE
          id = $2

        UNION

        SELECT
          categories.id,
          categories.parent_id
        FROM
          categories
        INNER JOIN
          ancestors
          ON categories.id = ancestors.parent_id
      )
      SELECT
        EXISTS (
          SELECT
            1
          FROM
            ancestors
          WHERE
            id = $1
        ) AS has_circular_hierarchy
      ;
    `,
    values: [categoryId, parentId],
  });

  return result.rows[0].has_circular_hierarchy;
}

async function softDelete(
  categoryId: string,
  userId: string,
  context: AuditContext = { actor_type: "system" },
): Promise<Category> {
  if (typeof categoryId !== "string" || !isValidUUID(categoryId)) {
    throw new ValidationError({
      message: "Identificador da categoria é inválido.",
      action: "Informe um identificador válido para a categoria.",
    });
  }

  const categoryFound = await findOneById(categoryId);

  if (!categoryFound) {
    throw new NotFoundError({
      message: "Categoria não encontrada.",
      action: "Verifique se o identificador da categoria está correto.",
    });
  }

  await validateCategoryDependencies(categoryId);

  const categoryDeleted = await auditEvent.runMutation<Category>(
    "categories",
    "soft_delete",
    context,
    {
      text: `
      UPDATE
        categories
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
      ;
    `,
      values: [categoryId, userId],
    },
    categoryId,
  );

  if (!categoryDeleted.rows[0]) {
    throw new NotFoundError({
      message: "Categoria não encontrada.",
      action: "Verifique se o identificador da categoria está correto.",
    });
  }

  return categoryDeleted.rows[0];

  async function validateCategoryDependencies(categoryId: string) {
    const dependencies = await database.query<{
      has_children: boolean;
    }>({
      text: `
        SELECT
          EXISTS (
            SELECT
              1
            FROM
              categories
            WHERE
              parent_id = $1
              AND deleted_at IS NULL
          ) AS has_children
        ;
      `,
      values: [categoryId],
    });

    if (dependencies.rows[0].has_children) {
      throw new ConflictError({
        message: "A categoria possui subcategorias vinculadas.",
        action:
          "Remova ou transfira as subcategorias antes de excluir esta categoria.",
      });
    }
  }
}

const category = {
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

export default category;
