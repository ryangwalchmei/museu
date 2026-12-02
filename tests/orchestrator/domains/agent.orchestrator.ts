import { faker } from "@faker-js/faker";

import agent, { AGENT_TYPES, CreateAgentInput } from "models/core/agent";

async function createAnAgent(agentInputValues: Partial<CreateAgentInput> = {}) {
  return await agent.create({
    agent_type: faker.helpers.arrayElement(AGENT_TYPES),
    name: faker.person.fullName(),
    alternative_names: [],
    biography: faker.lorem.paragraph(),
    start_year: 1950,
    end_year: null,
    date_description: null,
    email: faker.internet.email(),
    phone: faker.phone.number(),
    address: faker.location.streetAddress(),
    website_url: faker.internet.url(),
    internal_notes: faker.lorem.sentence(),
    is_active: true,
    ...agentInputValues,
  });
}

const orchestrator = {
  createAnAgent,
};

export default orchestrator;
