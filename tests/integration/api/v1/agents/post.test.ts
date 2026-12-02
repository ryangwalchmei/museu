import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/agents", () => {
  describe("Anonymous user", () => {
    test("Should not be able to create an agent", async () => {
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: "Agente de teste" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:agents".',
        status_code: 403,
      });
    });
  });

  describe("Default user", () => {
    test("Should not be able to create an agent", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action: 'Verifique se seu usuário possui a feature "create:agents".',
        status_code: 403,
      });
    });
  });

  describe("Privileged user", () => {
    test("Create an agent with all fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          agent_type: "organization",
          name: "Flora MDF",
          alternative_names: ["Flora", "Flora Industrial"],
          biography: "Histórico institucional.",
          start_year: 1980,
          end_year: 2020,
          date_description: "Datas documentadas.",
          email: "contato@example.com",
          phone: "12345678",
          address: "Rua de teste",
          website_url: "https://example.com",
          internal_notes: "Nota interna.",
          is_active: false,
        }),
      });
      expect(response.status).toBe(201);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        ...{
          agent_type: "organization",
          name: "Flora MDF",
          alternative_names: ["Flora", "Flora Industrial"],
          biography: "Histórico institucional.",
          start_year: 1980,
          end_year: 2020,
          date_description: "Datas documentadas.",
          email: "contato@example.com",
          phone: "12345678",
          address: "Rua de teste",
          website_url: "https://example.com",
          internal_notes: "Nota interna.",
          is_active: false,
        },
        id: expect.any(String),
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Create an agent with only required fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste" }),
      });
      expect(response.status).toBe(201);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        ...{
          agent_type: "person",
          name: "Agente de teste",
          alternative_names: [],
          biography: null,
          start_year: null,
          end_year: null,
          date_description: null,
          email: null,
          phone: null,
          address: null,
          website_url: null,
          internal_notes: null,
          is_active: true,
        },
        id: expect.any(String),
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Normalize surrounding whitespace", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: " Agente de teste ",
          alternative_names: [" Alias "],
          email: " contato@example.com ",
        }),
      });
      expect(response.status).toBe(201);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        ...{
          agent_type: "person",
          name: "Agente de teste",
          alternative_names: ["Alias"],
          biography: null,
          start_year: null,
          end_year: null,
          date_description: null,
          email: "contato@example.com",
          phone: null,
          address: null,
          website_url: null,
          internal_notes: null,
          is_active: true,
        },
        id: expect.any(String),
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Ignore protected fields", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          id: "invalid",
          deleted_at: "invalid",
          deleted_by: "invalid",
          created_at: "invalid",
          updated_at: "invalid",
        }),
      });
      expect(response.status).toBe(201);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        ...{
          agent_type: "person",
          name: "Agente de teste",
          alternative_names: [],
          biography: null,
          start_year: null,
          end_year: null,
          date_description: null,
          email: null,
          phone: null,
          address: null,
          website_url: null,
          internal_notes: null,
          is_active: true,
        },
        id: expect.any(String),
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Create an agent of type person", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", agent_type: "person" }),
      });
      expect(response.status).toBe(201);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        ...{
          agent_type: "person",
          name: "Agente de teste",
          alternative_names: [],
          biography: null,
          start_year: null,
          end_year: null,
          date_description: null,
          email: null,
          phone: null,
          address: null,
          website_url: null,
          internal_notes: null,
          is_active: true,
        },
        id: expect.any(String),
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Create an agent of type organization", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          agent_type: "organization",
        }),
      });
      expect(response.status).toBe(201);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        ...{
          agent_type: "organization",
          name: "Agente de teste",
          alternative_names: [],
          biography: null,
          start_year: null,
          end_year: null,
          date_description: null,
          email: null,
          phone: null,
          address: null,
          website_url: null,
          internal_notes: null,
          is_active: true,
        },
        id: expect.any(String),
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Create an agent of type family", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", agent_type: "family" }),
      });
      expect(response.status).toBe(201);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        ...{
          agent_type: "family",
          name: "Agente de teste",
          alternative_names: [],
          biography: null,
          start_year: null,
          end_year: null,
          date_description: null,
          email: null,
          phone: null,
          address: null,
          website_url: null,
          internal_notes: null,
          is_active: true,
        },
        id: expect.any(String),
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Create an agent of type group", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", agent_type: "group" }),
      });
      expect(response.status).toBe(201);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        ...{
          agent_type: "group",
          name: "Agente de teste",
          alternative_names: [],
          biography: null,
          start_year: null,
          end_year: null,
          date_description: null,
          email: null,
          phone: null,
          address: null,
          website_url: null,
          internal_notes: null,
          is_active: true,
        },
        id: expect.any(String),
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Create an agent of type other", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", agent_type: "other" }),
      });
      expect(response.status).toBe(201);
      const responseBody = await response.json();
      expect(responseBody).toEqual({
        ...{
          agent_type: "other",
          name: "Agente de teste",
          alternative_names: [],
          biography: null,
          start_year: null,
          end_year: null,
          date_description: null,
          email: null,
          phone: null,
          address: null,
          website_url: null,
          internal_notes: null,
          is_active: true,
        },
        id: expect.any(String),
        created_at: expect.any(String),
        updated_at: expect.any(String),
        deleted_at: null,
        deleted_by: null,
      });
    });

    test("Name with null", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: null }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome do agente é obrigatório.",
        action: "Insira um nome válido para o agente.",
        status_code: 400,
      });
    });

    test("Name with empty", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome do agente é obrigatório.",
        action: "Insira um nome válido para o agente.",
        status_code: 400,
      });
    });

    test("Name with whitespace", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: " " }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome do agente é obrigatório.",
        action: "Insira um nome válido para o agente.",
        status_code: 400,
      });
    });

    test("Name with numeric", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: 123 }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome do agente é obrigatório.",
        action: "Insira um nome válido para o agente.",
        status_code: 400,
      });
    });

    test("No name specified", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ agent_type: "person" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome do agente é obrigatório.",
        action: "Insira um nome válido para o agente.",
        status_code: 400,
      });
    });

    test("Name longer than 255 characters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "a".repeat(256) }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nome do agente não pode ter mais de 255 caracteres.",
        action: "Reduza o tamanho do nome do agente.",
        status_code: 400,
      });
    });

    test("Invalid agent type invalid", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          agent_type: "invalid",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tipo do agente é inválido.",
        action: "Selecione um tipo de agente válido.",
        status_code: 400,
      });
    });

    test("Invalid agent type None", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", agent_type: null }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tipo do agente é inválido.",
        action: "Selecione um tipo de agente válido.",
        status_code: 400,
      });
    });

    test("Invalid agent type 123", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", agent_type: 123 }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tipo do agente é inválido.",
        action: "Selecione um tipo de agente válido.",
        status_code: 400,
      });
    });

    test("Invalid agent type ", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", agent_type: "" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Tipo do agente é inválido.",
        action: "Selecione um tipo de agente válido.",
        status_code: 400,
      });
    });

    test("Invalid alternative names None", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          alternative_names: null,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nomes alternativos do agente são inválidos.",
        action: "Informe uma lista de nomes válidos para o agente.",
        status_code: 400,
      });
    });

    test("Invalid alternative names alias", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          alternative_names: "alias",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nomes alternativos do agente são inválidos.",
        action: "Informe uma lista de nomes válidos para o agente.",
        status_code: 400,
      });
    });

    test("Invalid alternative names [123]", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          alternative_names: [123],
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nomes alternativos do agente são inválidos.",
        action: "Informe uma lista de nomes válidos para o agente.",
        status_code: 400,
      });
    });

    test("Invalid alternative names [' ']", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          alternative_names: [" "],
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Nomes alternativos do agente são inválidos.",
        action: "Informe uma lista de nomes válidos para o agente.",
        status_code: 400,
      });
    });

    test("Duplicate alternative names", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          alternative_names: ["Alias", " alias "],
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O agente possui nomes alternativos duplicados.",
        action: "Remova os nomes alternativos duplicados.",
        status_code: 400,
      });
    });

    test("biography with invalid type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", biography: 123 }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: 'Campo "Biografia" do agente é inválido.',
        action: "Informe um texto válido ou não preencha esse campo.",
        status_code: 400,
      });
    });

    test("biography with empty text", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", biography: " " }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: 'Campo "Biografia" do agente é inválido.',
        action: "Informe um texto válido ou não preencha esse campo.",
        status_code: 400,
      });
    });

    test("biography longer than 10000 characters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          biography: "a".repeat(10001),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          'Campo "Biografia" do agente não pode ter mais de 10000 caracteres.',
        action: 'Reduza o tamanho do campo "Biografia".',
        status_code: 400,
      });
    });

    test("date_description with invalid type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          date_description: 123,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: 'Campo "Descrição das datas" do agente é inválido.',
        action: "Informe um texto válido ou não preencha esse campo.",
        status_code: 400,
      });
    });

    test("date_description with empty text", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          date_description: " ",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: 'Campo "Descrição das datas" do agente é inválido.',
        action: "Informe um texto válido ou não preencha esse campo.",
        status_code: 400,
      });
    });

    test("date_description longer than 500 characters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          date_description: "a".repeat(501),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          'Campo "Descrição das datas" do agente não pode ter mais de 500 caracteres.',
        action: 'Reduza o tamanho do campo "Descrição das datas".',
        status_code: 400,
      });
    });

    test("email with invalid type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", email: 123 }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: 'Campo "E-mail" do agente é inválido.',
        action: "Informe um texto válido ou não preencha esse campo.",
        status_code: 400,
      });
    });

    test("email with empty text", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", email: " " }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: 'Campo "E-mail" do agente é inválido.',
        action: "Informe um texto válido ou não preencha esse campo.",
        status_code: 400,
      });
    });

    test("email longer than 255 characters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          email: "a".repeat(256),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          'Campo "E-mail" do agente não pode ter mais de 255 caracteres.',
        action: 'Reduza o tamanho do campo "E-mail".',
        status_code: 400,
      });
    });

    test("phone with invalid type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", phone: 123 }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: 'Campo "Telefone" do agente é inválido.',
        action: "Informe um texto válido ou não preencha esse campo.",
        status_code: 400,
      });
    });

    test("phone with empty text", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", phone: " " }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: 'Campo "Telefone" do agente é inválido.',
        action: "Informe um texto válido ou não preencha esse campo.",
        status_code: 400,
      });
    });

    test("phone longer than 50 characters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          phone: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          'Campo "Telefone" do agente não pode ter mais de 50 caracteres.',
        action: 'Reduza o tamanho do campo "Telefone".',
        status_code: 400,
      });
    });

    test("address with invalid type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", address: 123 }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: 'Campo "Endereço" do agente é inválido.',
        action: "Informe um texto válido ou não preencha esse campo.",
        status_code: 400,
      });
    });

    test("address with empty text", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", address: " " }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: 'Campo "Endereço" do agente é inválido.',
        action: "Informe um texto válido ou não preencha esse campo.",
        status_code: 400,
      });
    });

    test("address longer than 1000 characters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          address: "a".repeat(1001),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          'Campo "Endereço" do agente não pode ter mais de 1000 caracteres.',
        action: 'Reduza o tamanho do campo "Endereço".',
        status_code: 400,
      });
    });

    test("website_url with invalid type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", website_url: 123 }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: 'Campo "Site" do agente é inválido.',
        action: "Informe um texto válido ou não preencha esse campo.",
        status_code: 400,
      });
    });

    test("website_url with empty text", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", website_url: " " }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: 'Campo "Site" do agente é inválido.',
        action: "Informe um texto válido ou não preencha esse campo.",
        status_code: 400,
      });
    });

    test("internal_notes with invalid type", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", internal_notes: 123 }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: 'Campo "Observações internas" do agente é inválido.',
        action: "Informe um texto válido ou não preencha esse campo.",
        status_code: 400,
      });
    });

    test("internal_notes with empty text", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", internal_notes: " " }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: 'Campo "Observações internas" do agente é inválido.',
        action: "Informe um texto válido ou não preencha esse campo.",
        status_code: 400,
      });
    });

    test("internal_notes longer than 5000 characters", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          internal_notes: "a".repeat(5001),
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message:
          'Campo "Observações internas" do agente não pode ter mais de 5000 caracteres.',
        action: 'Reduza o tamanho do campo "Observações internas".',
        status_code: 400,
      });
    });

    test("Invalid email", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", email: "invalid" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "E-mail do agente é inválido.",
        action: "Informe um endereço de e-mail válido.",
        status_code: 400,
      });
    });

    test("Invalid website invalid", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          website_url: "invalid",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "URL do site do agente é inválida.",
        action: "Informe uma URL válida com HTTP ou HTTPS.",
        status_code: 400,
      });
    });

    test("Invalid website ftp://example.com", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          website_url: "ftp://example.com",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "URL do site do agente é inválida.",
        action: "Informe uma URL válida com HTTP ou HTTPS.",
        status_code: 400,
      });
    });

    test("Invalid website https://user:pass@example.com", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          website_url: "https://user:pass@example.com",
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "URL do site do agente é inválida.",
        action: "Informe uma URL válida com HTTP ou HTTPS.",
        status_code: 400,
      });
    });

    test("Invalid start_year: 1900", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", start_year: "1900" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Ano inicial do agente é inválido.",
        action: "Informe um ano inteiro válido ou deixe o campo vazio.",
        status_code: 400,
      });
    });

    test("Invalid start_year: 1900.5", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", start_year: 1900.5 }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Ano inicial do agente é inválido.",
        action: "Informe um ano inteiro válido ou deixe o campo vazio.",
        status_code: 400,
      });
    });

    test("Invalid start_year: 2147483648", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          start_year: 2147483648,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Ano inicial do agente é inválido.",
        action: "Informe um ano inteiro válido ou deixe o campo vazio.",
        status_code: 400,
      });
    });

    test("Invalid end_year: 1900", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", end_year: "1900" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Ano final do agente é inválido.",
        action: "Informe um ano inteiro válido ou deixe o campo vazio.",
        status_code: 400,
      });
    });

    test("Invalid end_year: 1900.5", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", end_year: 1900.5 }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Ano final do agente é inválido.",
        action: "Informe um ano inteiro válido ou deixe o campo vazio.",
        status_code: 400,
      });
    });

    test("Invalid end_year: 2147483648", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", end_year: 2147483648 }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Ano final do agente é inválido.",
        action: "Informe um ano inteiro válido ou deixe o campo vazio.",
        status_code: 400,
      });
    });

    test("Invalid year range", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({
          name: "Agente de teste",
          start_year: 2020,
          end_year: 1900,
        }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O ano inicial do agente não pode ser maior que o ano final.",
        action: "Informe um intervalo de anos válido.",
        status_code: 400,
      });
    });

    test("Invalid active status None", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", is_active: null }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Status do agente é inválido.",
        action: "Informe um valor booleano para o status do agente.",
        status_code: 400,
      });
    });

    test("Invalid active status false", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Agente de teste", is_active: "false" }),
      });
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "Status do agente é inválido.",
        action: "Informe um valor booleano para o status do agente.",
        status_code: 400,
      });
    });

    test("Allow agents with the same name", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:agents"],
      });
      await orchestrator.createAnAgent({ name: "Homônimo" });
      const response = await fetch(`${webserver.origin}/api/v1/agents`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: `session_id=${session.token}`,
        },
        body: JSON.stringify({ name: "Homônimo" }),
      });
      expect(response.status).toBe(201);
    });
  });
});
