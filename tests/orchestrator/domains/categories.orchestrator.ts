import { faker } from "@faker-js/faker";
import category, { CreateCategoryInput } from "models/core/category";

async function createACategory(
  categoryInputValues: Partial<CreateCategoryInput> = {},
) {
  return await category.create({
    parent_id: null,
    code: faker.string.alphanumeric(10).toUpperCase(),
    name: faker.commerce.department(),
    description: faker.lorem.paragraph(),
    is_active: true,
    ...categoryInputValues,
  });
}

const orchestrator = {
  createACategory,
};

export default orchestrator;
