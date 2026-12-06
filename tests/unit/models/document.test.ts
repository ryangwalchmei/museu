import { afterEach, describe, expect, jest, test } from "@jest/globals";
import database from "infra/database";
import auditEvent from "models/audit-event";
import { NotFoundError } from "infra/errors";
import document from "models/core/document";

const id = "9e3d85ea-94a1-428b-8661-1c1c6bb1cf71";
const userId = "3b217e4f-bcb5-4a50-8da7-d704e9025d9b";
const emptyResult = {
  rows: [],
  rowCount: 0,
  command: "UPDATE",
  oid: 0,
  fields: [],
};

afterEach(async () => jest.restoreAllMocks());

describe("Document not found", () => {
  test("Reject deletion when no active document was updated", async () => {
    jest.spyOn(auditEvent, "runMutation").mockResolvedValue(emptyResult);

    await expect(document.softDelete(id, userId)).rejects.toEqual(
      new NotFoundError({
        message: "Documento não encontrado.",
        action: "Verifique se o identificador do documento está correto.",
      }),
    );
  });

  test("Reject update when the document was deleted after lookup", async () => {
    jest.spyOn(database, "query").mockResolvedValueOnce({
      ...emptyResult,
      command: "SELECT",
      rowCount: 1,
      rows: [{ id, storage_key: null }],
    });
    jest.spyOn(auditEvent, "runMutation").mockResolvedValue(emptyResult);

    await expect(document.update(id, { title: "Novo título" })).rejects.toEqual(
      new NotFoundError({
        message: "Documento não encontrado.",
        action: "Verifique se o identificador do documento está correto.",
      }),
    );
  });
});
