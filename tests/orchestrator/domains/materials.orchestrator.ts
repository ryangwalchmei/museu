import { faker } from "@faker-js/faker";
import material, { CreateMaterialInput } from "models/core/material";

async function createAMaterial(
  materialInputValues: Partial<CreateMaterialInput> = {},
) {
  return await material.create({
    name: `Material-${faker.string.uuid()}`,
    description: faker.lorem.paragraph(),
    reference_uri: faker.internet.url(),
    is_active: true,
    ...materialInputValues,
  });
}

const orchestrator = {
  createAMaterial,
};

export default orchestrator;
