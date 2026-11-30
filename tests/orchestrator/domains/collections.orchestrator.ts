import { faker } from "@faker-js/faker";
import collection, { CreateCollectionInput } from "models/core/collection";

async function createACollection(
  collectionInputValues?: CreateCollectionInput,
) {
  return await collection.create({
    name: collectionInputValues?.name || faker.commerce.department(),
    description: collectionInputValues?.description || faker.lorem.paragraph(),
    is_active: collectionInputValues?.is_active || faker.datatype.boolean(),
  });
}

const orchestrator = {
  createACollection,
};

export default orchestrator;
