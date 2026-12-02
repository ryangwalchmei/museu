import { describe, expect, test } from "@jest/globals";
import { AGENT_TYPES } from "models/core/agent";
import { canAccessAdmin, canAccessAdminFeature } from "lib/admin/types";
import {
  createAgentDraft,
  validateAgentDraft,
  agentPayload,
  isAgentRecord,
  agentTypeLabels,
} from "lib/admin/agents";

describe("Agent administration", () => {
  test("isolates management permissions and rejects public-only access", () => {
    expect(canAccessAdmin(["read:agents:public"])).toBe(false);
    expect(canAccessAdmin(["read:agents"])).toBe(false);
    expect(canAccessAdmin(["create:agents"])).toBe(false);
    const features = ["read:agents", "create:agents"];
    expect(canAccessAdmin(features)).toBe(true);
    expect(canAccessAdminFeature(features, "create:agents")).toBe(true);
    for (const feature of [
      "update:agents",
      "delete:agents",
      "read:locations",
      "read:user:others",
    ] as const)
      expect(canAccessAdminFeature(features, feature)).toBe(false);
  });
  test("labels all API types", () =>
    expect(Object.keys(agentTypeLabels).sort()).toEqual(
      [...AGENT_TYPES].sort(),
    ));
  test("converts blank fields to null, preserves zero/BCE dates, and splits alternative names by lines", () => {
    const draft = {
      ...createAgentDraft(),
      name: " Pessoa ",
      alternative_names: " Nome, Sobrenome\nOutro nome\n",
      start_year: "-200",
      end_year: "0",
    };
    expect(validateAgentDraft(draft)).toEqual({});
    expect(agentPayload(draft)).toMatchObject({
      name: "Pessoa",
      alternative_names: ["Nome, Sobrenome", "Outro nome"],
      start_year: -200,
      end_year: 0,
      biography: null,
      email: null,
    });
    const payload = agentPayload(draft);
    const record = {
      ...payload,
      id: "agent-id",
      created_at: "2026-12-02",
      updated_at: "2026-12-02",
    };
    expect(isAgentRecord(record)).toBe(true);
    expect(createAgentDraft(record).end_year).toBe("0");
    expect(isAgentRecord({ ...record, alternative_names: [123] })).toBe(false);
    expect(isAgentRecord({ ...record, internal_notes: undefined })).toBe(false);
  });
  test("validates duplicate names, year ranges, contact and website fields", () => {
    const draft = {
      ...createAgentDraft(),
      alternative_names: "Nome\n nome ",
      start_year: "2000",
      end_year: "1900",
      email: "bad",
      website_url: "javascript:alert(1)",
    };
    expect(Object.keys(validateAgentDraft(draft)).sort()).toEqual(
      ["name", "alternative_names", "end_year", "email", "website_url"].sort(),
    );
    expect(
      validateAgentDraft({ ...createAgentDraft(), start_year: "1.5" })
        .start_year,
    ).toBeDefined();
    expect(
      validateAgentDraft({ ...createAgentDraft(), end_year: "2147483648" })
        .end_year,
    ).toBeDefined();
    expect(
      validateAgentDraft({
        ...createAgentDraft(),
        website_url: "https://user:password@example.com",
      }).website_url,
    ).toBeDefined();
  });
});
