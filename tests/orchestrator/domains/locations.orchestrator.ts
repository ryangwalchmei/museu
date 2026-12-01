import { faker } from "@faker-js/faker";

import location, {
  CreateLocationInput,
  LOCATION_TYPES,
} from "models/core/location";

async function createALocation(
  locationInputValues: Partial<CreateLocationInput> = {},
) {
  return await location.create({
    parent_id: null,
    code: faker.string.alphanumeric(10).toUpperCase(),
    name: faker.location.city(),
    location_type: faker.helpers.arrayElement(LOCATION_TYPES),
    description: faker.lorem.paragraph(),
    address: faker.location.streetAddress(),
    access_notes: faker.lorem.sentence(),
    is_active: true,
    ...locationInputValues,
  });
}

const orchestrator = {
  createALocation,
};

export default orchestrator;
