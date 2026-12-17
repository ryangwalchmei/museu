import { describe, expect, test } from "@jest/globals";
import { matchesOption, recordSearchTerms } from "lib/admin/option-search";

const record = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-000000000001",
  title: "Rádio de mesa",
  record_code: "IT-0042",
  description: "Receptor de madeira da década de 1950",
  inscriptions: "Fabricado em Fortaleza",
};
const option = {
  id: record.id,
  label: record.title,
  searchTerms: recordSearchTerms(record),
};

describe("Related record search", () => {
  test.each([
    record.id.toUpperCase(),
    "4aaa-8aaa",
    "IT-0042",
    "radio",
    "madeira radio",
    "FORTALEZA 1950",
  ])("finds by identifying terms: %s", (query) => {
    expect(matchesOption(option, query)).toBe(true);
  });
  test("requires every word, supports whitespace and keeps empty searches", () => {
    expect(matchesOption(option, "  madeira\t radio  ")).toBe(true);
    expect(matchesOption(option, "radio plastico")).toBe(false);
    expect(matchesOption(option, "   ")).toBe(true);
  });
  test("finds additional item identifiers without adding unrelated options", () => {
    expect(matchesOption(option, "INV-ANTIGO-99", ["INV-ANTIGO-99"])).toBe(
      true,
    );
    expect(matchesOption(option, "INV-ANTIGO-99")).toBe(false);
  });
  test.each([
    [{ alternative_names: ["Zé do rádio"] }, "ze radio"],
    [{ reference_number: "DOC/2026/42" }, "doc/2026/42"],
    [{ code: "curador" }, "curador"],
    [{ original_filename: "fachada.jpg", checksum_sha256: "a1b2c3" }, "a1b2c3"],
    [{ storage_key: "acervo/foto-42.jpg" }, "foto-42"],
    [{ entry_id: "entrada-42" }, "entrada-42"],
  ])("preserves identification metadata: %j", (metadata, query) => {
    const terms = recordSearchTerms(metadata);
    expect(
      matchesOption({ id: "id", label: "Registro", searchTerms: terms }, query),
    ).toBe(true);
  });
  test("does not index unrelated fields or stringify missing data", () => {
    expect(
      recordSearchTerms({
        description: null,
        code: undefined,
        is_active: true,
        password: "secret",
        created_by: "other-id",
        alternative_names: [null, "Nome"],
      }),
    ).toEqual(["Nome"]);
  });
});
