import { beforeAll, describe, expect, test } from "@jest/globals";
import database from "infra/database";
import webserver from "infra/webserver";
import type { Agent } from "models/core/agent";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("GET /api/v1/agents", () => {
  describe("Anonymous user", () => {
    test("Should not be able to read an agent", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
        },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:agents".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to read an agent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "read:agents".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("List active and inactive agents", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const agentCreated = await orchestrator.createAnAgent();
      const inactive = await orchestrator.createAnAgent({ is_active: false });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
      });
      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(Array.isArray(responseBody)).toBe(true);
      expect(responseBody).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: agentCreated.id }),
        ]),
      );
      expect(responseBody).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: inactive.id })]),
      );
    });

    test("List only active agents", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const agentCreated = await orchestrator.createAnAgent();
      const inactive = await orchestrator.createAnAgent({ is_active: false });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents?include_inactive=false`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(Array.isArray(responseBody)).toBe(true);
      expect(responseBody).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: agentCreated.id }),
        ]),
      );
      expect(responseBody).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ id: inactive.id })]),
      );
      expect(responseBody.every((item: Agent) => item.is_active)).toBe(true);
    });

    test("Include inactive agents explicitly", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const inactive = await orchestrator.createAnAgent({ is_active: false });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents?include_inactive=true`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(Array.isArray(responseBody)).toBe(true);
      expect(responseBody).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: inactive.id })]),
      );
    });

    test("Filter by agent type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const organization = await orchestrator.createAnAgent({
        agent_type: "organization",
      });
      const person = await orchestrator.createAnAgent({ agent_type: "person" });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents?agent_type=organization`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(Array.isArray(responseBody)).toBe(true);
      expect(responseBody).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: organization.id }),
        ]),
      );
      expect(responseBody).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ id: person.id })]),
      );
      expect(
        responseBody.every((item: Agent) => item.agent_type === "organization"),
      ).toBe(true);
    });

    test("Search by main name", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const agentCreated = await orchestrator.createAnAgent({
        name: "UniqueMainAgentXYZ",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents?search=uniquemainagentxyz`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(Array.isArray(responseBody)).toBe(true);
      expect(responseBody).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: agentCreated.id }),
        ]),
      );
    });

    test("Search by alternative name", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const agentCreated = await orchestrator.createAnAgent({
        alternative_names: ["UniqueAliasXYZ"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents?search=uniquealiasxyz`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(Array.isArray(responseBody)).toBe(true);
      expect(responseBody).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: agentCreated.id }),
        ]),
      );
    });

    test("Combine filters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const agentCreated = await orchestrator.createAnAgent({
        agent_type: "organization",
        name: "CombinedXYZ",
        is_active: true,
      });
      const inactive = await orchestrator.createAnAgent({
        agent_type: "organization",
        name: "CombinedXYZ",
        is_active: false,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents?agent_type=organization&search=combinedxyz&include_inactive=false`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(Array.isArray(responseBody)).toBe(true);
      expect(responseBody).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: agentCreated.id }),
        ]),
      );
      expect(responseBody).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ id: inactive.id })]),
      );
    });

    test("Return empty array when no agent matches", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents?search=NoMatchUniqueXYZ98765`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(Array.isArray(responseBody)).toBe(true);
      expect(responseBody).toEqual([]);
    });

    test("Exclude deleted agents", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const { user } = await orchestrator.createAuthenticatedUser();
      const agentCreated = await orchestrator.createAnAgent();
      await database.query({
        text: "UPDATE agents SET deleted_at = now(), deleted_by = $2, is_active = false WHERE id = $1",
        values: [agentCreated.id, user.id],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
      });
      expect(response.status).toBe(200);
      const responseBody = await response.json();
      expect(Array.isArray(responseBody)).toBe(true);
      expect(responseBody).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: agentCreated.id }),
        ]),
      );
    });

    test("Reject filter ?agent_type=invalid", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents?agent_type=invalid`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tipo do agente é inválido.",
        action: "Selecione um tipo de agente válido.",
        status_code: 400,
      });
    });

    test("Reject filter ?agent_type=person&agent_type=group", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents?agent_type=person&agent_type=group`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tipo do agente é inválido.",
        action: "Selecione um tipo de agente válido.",
        status_code: 400,
      });
    });

    test("Reject filter ?search=a&search=b", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents?search=a&search=b`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Termo de pesquisa inválido.",
        action: "Informe um texto válido para pesquisa.",
        status_code: 400,
      });
    });

    test("Reject filter ?include_inactive=invalid", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["read:agents"],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/agents?include_inactive=invalid`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Cookie: `session_id=${session.token}`,
          },
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Filtro de agentes inativos é inválido.",
        action: "Informe true ou false para include_inactive.",
        status_code: 400,
      });
    });
  });
});
