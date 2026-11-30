import database from "infra/database";
import { ValidationError } from "infra/errors";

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

async function create(categoryInputValues: CreateCategoryInput) {
  await validateCategory(categoryInputValues);

  const category = await database.query<Category>({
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
  });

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

const category = {
  create,
  findOneById,
  findOneByCode,
  findAll,
  findAllRoots,
  findAllByParentId,
  findTree,
};

export default category;
