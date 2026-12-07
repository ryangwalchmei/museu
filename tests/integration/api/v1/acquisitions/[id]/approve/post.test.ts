import { beforeAll, describe, expect, test } from "@jest/globals";
import webserver from "infra/webserver";
import orchestrator from "tests/orchestrator";
import acquisition from "models/core/acquisition";
import collectionItem from "models/core/collection-item";
import entryItem from "models/core/entry-item";
import entryRecord from "models/core/entry-record";
import document from "models/core/document";
import auditEvent from "models/audit-event";
import database from "infra/database";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("POST /api/v1/acquisitions/[id]/approve", () => {
  describe("Anonymous user", () => {
    test("Should not be able to approve acquisitions", async () => {
      const item = await orchestrator.createAcquisition();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/approve`,
        { method: "POST" },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "approve:acquisitions".',
        status_code: 403,
      });
    });
  });
  describe("Default user", () => {
    test("Should not be able to approve acquisitions", async () => {
      const { session } = await orchestrator.createAuthenticatedUser();
      const item = await orchestrator.createAcquisition();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/approve`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(403);
      expect(responseBody).toEqual({
        name: "ForbiddenError",
        message: "Você não possui permissão para executar essa ação",
        action:
          'Verifique se seu usuário possui a feature "approve:acquisitions".',
        status_code: 403,
      });
    });
  });
  describe("Privileged user", () => {
    test("Approve and incorporate with approval permission only", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["approve:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      const link = await orchestrator.createAcquisitionItem({
        acquisition_id: item.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/approve`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        status: "approved",
        approved_at: expect.any(String),
        approved_by: user.id,
        updated_by: user.id,
        updated_at: expect.any(String),
      });
      expect(
        (await collectionItem.findOneById(link.item_id)).accession_status,
      ).toBe("accessioned");
      const events = await auditEvent.listAll({
        request_id: response.headers.get("x-request-id")!,
      });
      expect(events).toHaveLength(2);
      expect(events.map((event) => event.action).sort()).toEqual([
        "approve",
        "update",
      ]);
    });

    test("Resolve received entry link and retain historical evidence", async () => {
      const { session, user } = await orchestrator.createAuthenticatedUser({
        features: ["approve:acquisitions"],
      });
      const evidence = await orchestrator.createDocument();
      const item = await orchestrator.createAcquisition({
        title_document_id: evidence.id,
      });
      const entry = await orchestrator.createEntryItem();
      await entryRecord.receive(entry.entry_id, "2026-01-01T12:00:00Z", {
        actor_type: "user",
        actor_user_id: user.id,
      });
      await orchestrator.createAcquisitionItem({
        acquisition_id: item.id,
        item_id: entry.item_id,
        entry_item_id: entry.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/approve`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(200);
      expect(responseBody).toEqual({
        ...JSON.parse(JSON.stringify(item)),
        status: "approved",
        approved_at: expect.any(String),
        approved_by: user.id,
        updated_by: user.id,
        updated_at: expect.any(String),
      });
      const resolved = await entryItem.findOneById(entry.id);
      expect(resolved.outcome).toBe("accessioned");
      expect(resolved.resolution_document_id).toBe(evidence.id);
      expect(resolved.resolved_at?.toISOString()).toBe(
        responseBody.approved_at,
      );
      await expect(document.softDelete(evidence.id, user.id)).rejects.toThrow(
        "Este documento comprova uma aquisição aprovada.",
      );
      await expect(
        collectionItem.update(entry.item_id, {
          accession_status: "not_accessioned",
        }),
      ).rejects.toThrow("O item pertence a uma aquisição aprovada.");
      await expect(
        collectionItem.softDelete(entry.item_id, user.id, "Teste"),
      ).rejects.toThrow("O item pertence a uma aquisição aprovada.");
    });

    test("Reject approval without valid links", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["approve:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/approve`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo acquisition_items é inválido.",
        action: "Vincule ao menos um item válido antes de aprovar a aquisição.",
        status_code: 400,
      });
    });

    test("Reject unreceived entry without changing any item or audit", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["approve:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      const first = await orchestrator.createAcquisitionItem({
        acquisition_id: item.id,
      });
      const entry = await orchestrator.createEntryItem();
      await orchestrator.createAcquisitionItem({
        acquisition_id: item.id,
        item_id: entry.item_id,
        entry_item_id: entry.id,
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/approve`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo entry_item_id é inválido.",
        action:
          "Confirme o recebimento e selecione um vínculo pendente, não invalidado e do mesmo item.",
        status_code: 400,
      });
      expect((await acquisition.findOneById(item.id)).status).toBe("draft");
      expect(
        (await collectionItem.findOneById(first.item_id)).accession_status,
      ).toBe("not_accessioned");
      expect(
        (await collectionItem.findOneById(entry.item_id)).accession_status,
      ).toBe("not_accessioned");
      expect(
        await auditEvent.listAll({
          request_id: response.headers.get("x-request-id")!,
        }),
      ).toEqual([]);
    });

    test("Reject stale links when the item became inactive", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["approve:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      const link = await orchestrator.createAcquisitionItem({
        acquisition_id: item.id,
      });
      await database.query({
        text: "UPDATE collection_items SET is_active=false WHERE id=$1",
        values: [link.item_id],
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/approve`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo item_id é inválido.",
        action:
          "Todos os itens devem estar ativos, não excluídos e ainda não incorporados.",
        status_code: 400,
      });
    });

    test("Reject future accession date", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["approve:acquisitions"],
      });
      const item = await orchestrator.createAcquisition();
      await orchestrator.createAcquisitionItem({
        acquisition_id: item.id,
        accessioned_on: "9999-12-31",
      });
      const response = await fetch(
        `${webserver.origin}/api/v1/acquisitions/${item.id}/approve`,
        { method: "POST", headers: { Cookie: `session_id=${session.token}` } },
      );
      const responseBody = await response.json();
      expect(response.status).toBe(400);
      expect(responseBody).toEqual({
        name: "ValidationError",
        message: "O campo accessioned_on é inválido.",
        action: "A data de incorporação não pode estar no futuro ao aprovar.",
        status_code: 400,
      });
    });

    test("Concurrent approvals cannot incorporate the same item twice", async () => {
      const { session } = await orchestrator.createAuthenticatedUser({
        features: ["approve:acquisitions"],
      });
      const first = await orchestrator.createAcquisitionItem();
      const second = await orchestrator.createAcquisitionItem({
        item_id: first.item_id,
      });
      const responses = await Promise.all([
        fetch(
          `${webserver.origin}/api/v1/acquisitions/${first.acquisition_id}/approve`,
          {
            method: "POST",
            headers: { Cookie: `session_id=${session.token}` },
          },
        ),
        fetch(
          `${webserver.origin}/api/v1/acquisitions/${second.acquisition_id}/approve`,
          {
            method: "POST",
            headers: { Cookie: `session_id=${session.token}` },
          },
        ),
      ]);
      const responseBodies = await Promise.all(
        responses.map((response) => response.json()),
      );
      expect(responses.map((response) => response.status).sort()).toEqual([
        200, 400,
      ]);
      expect(
        responseBodies[
          responses.findIndex((response) => response.status === 400)
        ],
      ).toEqual({
        name: "ValidationError",
        message: "O campo item_id é inválido.",
        action:
          "Todos os itens devem estar ativos, não excluídos e ainda não incorporados.",
        status_code: 400,
      });
      const states = await Promise.all([
        acquisition.findOneById(first.acquisition_id),
        acquisition.findOneById(second.acquisition_id),
      ]);
      expect(states.map((item) => item.status).sort()).toEqual([
        "approved",
        "draft",
      ]);
    });
  });
});
