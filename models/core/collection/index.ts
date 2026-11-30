import database from "infra/database";
import { NotFoundError, ValidationError } from "infra/errors";
import { User } from "models/user/types";

export interface CreateCollectionInput {
  name: string;
  description: string;
  is_active?: boolean;
}

export type Collection = {
  id: string;
  name: string;
  description: string;
  is_active?: boolean;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  deleted_by: string | null;
};

type UpdateCollectionInput = Partial<CreateCollectionInput>;

async function listAll() {
  const collections = await database.query<Collection>({
    text: `
      SELECT
        *
      FROM
        collections
      WHERE
        deleted_at IS NULL
      ORDER BY
        created_at DESC,
        updated_at DESC
    ;`,
  });

  return collections.rows;
}

async function create(collectionInputValues: CreateCollectionInput) {
  await validateCollection(collectionInputValues);

  const collection = await database.query({
    text: `
    INSERT INTO
      collections (
      name,
      description,
      is_active
      )
    VALUES
      ($1, $2, $3)
    RETURNING
      *
    ;`,
    values: [
      collectionInputValues.name,
      collectionInputValues.description,
      collectionInputValues.is_active,
    ],
  });

  return collection.rows[0] as Collection;

  async function validateCollection(
    collectionInputValues: CreateCollectionInput,
  ) {
    if (!collectionInputValues.name) {
      throw new ValidationError({
        message: "Nome da coleção é obrigatório.",
        action: "Insira um nome para a coleção.",
      });
    }

    if (collectionInputValues.name.length > 254) {
      throw new ValidationError({
        message: "Nome da coleção não pode ter mais de 254 caracteres.",
        action: "Reduza o tamanho do nome da coleção.",
      });
    }

    if (
      collectionInputValues.name === " " ||
      collectionInputValues.name === ""
    ) {
      throw new ValidationError({
        message: "Nome da coleção não pode ser vazio.",
        action: "Insira um nome válido para a coleção.",
      });
    }

    if (
      typeof collectionInputValues.description !== "string" ||
      collectionInputValues.description === " " ||
      collectionInputValues.description === "" ||
      collectionInputValues.description === null
    ) {
      throw new ValidationError({
        message: "Descrição da coleção é obrigatória.",
        action: "Insira uma descrição para a coleção.",
      });
    }

    if (collectionInputValues.description.length > 1000) {
      throw new ValidationError({
        message: "Descrição da coleção não pode ter mais de 1000 caracteres.",
        action: "Reduza o tamanho da descrição da coleção.",
      });
    }

    if (typeof collectionInputValues.is_active !== "boolean") {
      throw new ValidationError({
        message: "Status da coleção é obrigatório.",
        action: "Defina o status da coleção.",
      });
    }
  }
}

async function update(
  collectionId: string,
  collectionInputValues: UpdateCollectionInput,
) {
  const collectionUpdated = await database.query({
    text: `
      UPDATE
        collections
      SET
        name = COALESCE($2,name),
        description = COALESCE($3::varchar, description),
        is_active = COALESCE($4, is_active),
        updated_at = timezone('utc', now())
      WHERE
        id = $1
        AND deleted_at IS NULL
      RETURNING
        *
      ;
    `,
    values: [
      collectionId,
      collectionInputValues.name,
      collectionInputValues.description,
      collectionInputValues.is_active,
    ],
  });

  if (collectionUpdated.rowCount === 0) {
    throw new NotFoundError({
      message: "A coleção informada não foi encontrada.",
      action: "Verifique se o ID da coleção está correto.",
    });
  }

  return collectionUpdated.rows[0] as Collection;
}

async function findOneById(collectionId: string) {
  const collections = await database.query<Collection>({
    text: `
      SELECT
        *
      FROM
        collections
      WHERE
        id = $1
        AND deleted_at IS NULL
      ;
    `,
    values: [collectionId],
  });

  return collections.rows[0];
}

async function softDelete(
  collectionId: string,
  user: User,
): Promise<Collection | undefined> {
  const collectionDeleted = await database.query<Collection>({
    text: `
      UPDATE
        collections
      SET
        deleted_at = timezone('utc', now()),
        deleted_by = $2,
        is_active = false,
        updated_at = timezone('utc', now())
      WHERE
        id = $1
        AND deleted_at IS NULL
      RETURNING
        *
      ;
    `,
    values: [collectionId, user.id],
  });

  return collectionDeleted.rows[0];
}
const collection = {
  create,
  listAll,
  update,
  findOneById,
  softDelete,
};

export default collection;
