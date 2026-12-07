import location from "models/core/location";
import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/item_movements", () => {
  describe("Anonymous user", () => {
    test("Should not be able to create item movements", async () => {
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements`,
        { method: "POST" },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:item_movements".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to create item movements", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "create:item_movements".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Register the first location and derive responsibility from the session", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_movements"],
      });
      const item = await orchestrator.createCollectionItem();
      const destination = await orchestrator.createALocation();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            to_location_id: destination.id,
            moved_at: "2026-01-01T12:00:00Z",
            reason: " Transferência para guarda ",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        sequence_number: 1,
        from_location_id: null,
        to_location_id: destination.id,
        moved_at: "2026-01-01T12:00:00.000Z",
        reason: "Transferência para guarda",
        authorized_by: user.id,
        performed_by_agent_id: null,
        document_id: null,
        notes: null,
        created_by: user.id,
        updated_by: user.id,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        voided_at: null,
        voided_by: null,
        void_reason: null,
        supersedes_id: null,
      });
    });
    test("Ignore forged sequence origin and author fields", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_movements"],
      });
      const item = await orchestrator.createCollectionItem();
      const destination = await orchestrator.createALocation();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            to_location_id: destination.id,
            moved_at: "2026-01-01T12:00:00Z",
            reason: " Transferência para guarda ",
            sequence_number: 999,
            from_location_id: destination.id,
            authorized_by: destination.id,
            created_by: destination.id,
            voided_at: "2026-01-01",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        id: expect.any(String),
        item_id: item.id,
        sequence_number: 1,
        from_location_id: null,
        to_location_id: destination.id,
        moved_at: "2026-01-01T12:00:00.000Z",
        reason: "Transferência para guarda",
        authorized_by: user.id,
        performed_by_agent_id: null,
        document_id: null,
        notes: null,
        created_by: user.id,
        updated_by: user.id,
        created_at: expect.any(String),
        updated_at: expect.any(String),
        voided_at: null,
        voided_by: null,
        void_reason: null,
        supersedes_id: null,
      });
    });
    test("Derive origin and next sequence from the last valid movement", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_movements"],
      });
      const movement = await orchestrator.createItemMovement({
        moved_at: "2026-01-01T12:00:00Z",
      });
      const destination = await orchestrator.createALocation();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: movement.item_id,
            to_location_id: destination.id,
            moved_at: "2026-01-02T12:00:00Z",
            reason: "Transferência",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(201);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(movement)),
        id: expect.any(String),
        sequence_number: 2,
        from_location_id: movement.to_location_id,
        to_location_id: destination.id,
        moved_at: "2026-01-02T12:00:00.000Z",
        reason: "Transferência",
        authorized_by: user.id,
        created_by: user.id,
        updated_by: user.id,
        created_at: expect.any(String),
        updated_at: expect.any(String),
      });
    });
    test("Reject a future movement", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_movements"],
      });
      const item = await orchestrator.createCollectionItem();
      const destination = await orchestrator.createALocation();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            to_location_id: destination.id,
            reason: " Transferência para guarda ",
            moved_at: "2999-01-01T12:00:00Z",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo moved_at é inválido.",
        action:
          "Informe uma data e hora válida, com fuso horário, que não esteja no futuro.",
        status_code: 400,
      });
    });
    test("Reject an impossible calendar date", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_movements"],
      });
      const item = await orchestrator.createCollectionItem();
      const destination = await orchestrator.createALocation();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            to_location_id: destination.id,
            reason: " Transferência para guarda ",
            moved_at: "2026-02-30T12:00:00Z",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo moved_at é inválido.",
        action:
          "Informe uma data e hora válida, com fuso horário, que não esteja no futuro.",
        status_code: 400,
      });
    });
    test("Reject an empty movement reason", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_movements"],
      });
      const item = await orchestrator.createCollectionItem();
      const destination = await orchestrator.createALocation();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            to_location_id: destination.id,
            moved_at: "2026-01-01T12:00:00Z",
            reason: " ",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo reason é inválido.",
        action: "Informe um motivo de até 2000 caracteres.",
        status_code: 400,
      });
    });
    test("Reject an invalid item ID", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_movements"],
      });
      const destination = await orchestrator.createALocation();
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            to_location_id: destination.id,
            moved_at: "2026-01-01T12:00:00Z",
            reason: " Transferência para guarda ",
            item_id: "invalid",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo item_id é inválido.",
        action: "Informe um UUID válido.",
        status_code: 400,
      });
    });
    test("Reject an inactive destination", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_movements"],
      });
      const item = await orchestrator.createCollectionItem();
      const destination = await orchestrator.createALocation();
      await location.update(destination.id, { is_active: false });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: item.id,
            to_location_id: destination.id,
            moved_at: "2026-01-01T12:00:00Z",
            reason: " Transferência para guarda ",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo to_location_id é inválido.",
        action:
          "Selecione uma localização não excluída e ativa para o destino.",
        status_code: 400,
      });
    });
    test("Reject movement to the current location", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["create:item_movements"],
      });
      const movement = await orchestrator.createItemMovement({
        moved_at: "2026-01-01T12:00:00Z",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/item_movements`,
        {
          method: "POST",
          headers: {
            Cookie: `session_id=${session.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            item_id: movement.item_id,
            to_location_id: movement.to_location_id,
            moved_at: "2026-01-02T12:00:00Z",
            reason: "Transferência",
          }),
        },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo to_location_id é inválido.",
        action: "O destino deve ser diferente da localização atual.",
        status_code: 400,
      });
    });
  });
});
