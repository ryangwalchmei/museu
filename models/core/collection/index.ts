import database from "infra/database";
import { ValidationError } from "infra/errors";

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

const collection = {
  create,
  listAll,
};

export default collection;
