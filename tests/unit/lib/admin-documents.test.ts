import { describe, expect, test } from "@jest/globals";
import {
  createDocumentUpload,
  isDocumentRecord,
  isDocumentUrl,
  validateDocumentFile,
} from "lib/admin/documents";

describe("Document administration", () => {
  test("Accept only complete internal records", () => {
    const item = {
      id: "id",
      title: "Termo",
      document_type: "donation",
      access_level: "internal",
      created_at: "2026-12-04T00:00:00.000Z",
      updated_at: "2026-12-04T00:00:00.000Z",
      reference_number: null,
      document_date: null,
      date_description: null,
      author_agent_id: null,
      storage_key: null,
      external_url: null,
      mime_type: null,
      size_bytes: null,
      checksum_sha256: null,
      physical_location_id: null,
      description: null,
      deleted_at: null,
      deleted_by: null,
    };
    expect(isDocumentRecord(item)).toBe(true);
    expect(isDocumentRecord({ ...item, access_level: "restricted" })).toBe(
      true,
    );
    expect(isDocumentRecord({ ...item, access_level: "private" })).toBe(false);
    expect(isDocumentRecord({ ...item, storage_key: undefined })).toBe(false);
  });
  test("Reject unsafe external URLs", () => {
    expect(isDocumentUrl("https://example.com/document.pdf")).toBe(true);
    expect(isDocumentUrl("javascript:alert(1)")).toBe(false);
    expect(isDocumentUrl("https://user:password@example.com/a")).toBe(false);
    expect(isDocumentUrl("https://example.com/a b")).toBe(false);
  });
  test("Validate files before upload", () => {
    expect(validateDocumentFile(null)).toBe(
      "Selecione um arquivo para enviar.",
    );
    expect(validateDocumentFile({ name: "file.pdf", size: 0 })).toBe(
      "O arquivo está vazio. Selecione outro arquivo.",
    );
    expect(
      validateDocumentFile({ name: "file.pdf", size: 50 * 1024 * 1024 + 1 }),
    ).toBe("O arquivo excede o limite de 50 MB.");
    expect(validateDocumentFile({ name: "file.exe", size: 10 })).toBe(
      "Selecione um dos formatos de documento aceitos.",
    );
    expect(
      validateDocumentFile({ name: "file.PDF", size: 50 * 1024 * 1024 }),
    ).toBe("");
  });
  test("Upload only metadata and preserve explicit null values", async () => {
    const metadata = {
      title: "Termo",
      document_type: "donation",
      author_agent_id: null,
      access_level: "internal" as const,
      storage_key: "forged",
    };
    const data = createDocumentUpload(
      new File(["pdf bytes"], "termo.pdf"),
      metadata,
    );
    expect(data.get("title")).toBe("Termo");
    expect(data.get("author_agent_id")).toBe("");
    expect(data.get("physical_location_id")).toBeNull();
    expect(data.get("storage_key")).toBeNull();
    expect(await (data.get("file") as File).text()).toBe("pdf bytes");
  });
});
