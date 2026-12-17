import { afterEach, describe, expect, jest, test } from "@jest/globals";
import type { NextApiRequest, NextApiResponse } from "next";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import migrator from "models/migrator";
import { migratePreview } from "pages/api/v1/migrations/preview";

const secret = "a".repeat(64);
const sha = "b".repeat(40);
const originalEnv = { ...process.env };
afterEach(() => {
  process.env = { ...originalEnv };
  jest.restoreAllMocks();
});
function setup() {
  process.env.VERCEL_ENV = "preview";
  process.env.PREVIEW_MIGRATIONS_TOKEN = secret;
  process.env.VERCEL_GIT_COMMIT_SHA = sha;
  const run = jest
    .spyOn(migrator, "runPendingMigrations")
    .mockResolvedValue([]);
  const req = {
    headers: { authorization: `Bearer ${secret}` },
    body: { sha },
  } as NextApiRequest;
  const res = { setHeader: jest.fn(), status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  return { run, req, res, response: res as unknown as NextApiResponse };
}

describe("Preview migration automation", () => {
  test.each(["production", "development", ""])(
    "refuses environment %s before opening the database",
    async (environment) => {
      const { run, req, response } = setup();
      process.env.VERCEL_ENV = environment;
      await expect(migratePreview(req, response)).rejects.toMatchObject({
        statusCode: 403,
      });
      expect(run).not.toHaveBeenCalled();
    },
  );
  test.each([undefined, "", "Bearer wrong", `Bearer ${"c".repeat(64)}`])(
    "refuses invalid authorization %s",
    async (authorization) => {
      const { run, req, response } = setup();
      req.headers.authorization = authorization;
      await expect(migratePreview(req, response)).rejects.toMatchObject({
        statusCode: 403,
      });
      expect(run).not.toHaveBeenCalled();
    },
  );
  test.each(["", "short"])(
    "fails closed for a missing or short configured token",
    async (token) => {
      const { run, req, response } = setup();
      process.env.PREVIEW_MIGRATIONS_TOKEN = token;
      req.headers.authorization = `Bearer ${token}`;
      await expect(migratePreview(req, response)).rejects.toMatchObject({
        statusCode: 403,
      });
      expect(run).not.toHaveBeenCalled();
    },
  );
  test("refuses a different commit", async () => {
    const { run, req, response } = setup();
    req.body.sha = "c".repeat(40);
    await expect(migratePreview(req, response)).rejects.toMatchObject({
      statusCode: 409,
    });
    expect(run).not.toHaveBeenCalled();
  });
  test("runs without a session and confirms a no-op migration", async () => {
    const { run, req, res, response } = setup();
    await migratePreview(req, response);
    expect(run).toHaveBeenCalledTimes(1);
    expect(res.setHeader).toHaveBeenCalledWith(
      "Cache-Control",
      "private, no-store",
    );
    expect(res.json).toHaveBeenCalledWith({ ok: true, sha, applied: 0 });
  });
  test("does not report success when the migration fails", async () => {
    const { run, req, res, response } = setup();
    run.mockRejectedValue(new Error("Database unavailable"));
    await expect(migratePreview(req, response)).rejects.toThrow(
      "Database unavailable",
    );
    expect(res.json).not.toHaveBeenCalled();
  });
});

const workflow = JSON.parse(
  readFileSync("infra/n8n/preview-migrations.json", "utf8"),
);
const validation = workflow.nodes.find(
  (node: { name: string }) => node.name === "Validar preview",
).parameters.jsCode;
const event = {
  project_id: "prj_mTs0f1uq7qL1jU19vX9QARP9C2mX",
  environment: "preview",
  state: "success",
  sha,
  url: "https://museu-example.vercel.app",
};
function validate(body: unknown) {
  return vm.runInNewContext(`(function () { ${validation} })()`, {
    $input: { first: () => ({ json: { body } }) },
  });
}
describe("n8n importable workflow", () => {
  test("validates a preview and preserves its exact deployment URL and SHA", () => {
    expect(validate(event)).toEqual([{ json: { url: event.url, sha } }]);
    expect(validation).toBe(
      readFileSync("infra/n8n/validate-preview.txt", "utf8"),
    );
  });
  test.each([
    { environment: "production" },
    { project_id: "other" },
    { state: "error" },
    { sha: "bad" },
    { url: "http://localhost" },
    { url: "https://example.com" },
    { url: "https://museu.vercel.app.evil.test" },
    { url: "https://user:pass@museu.vercel.app" },
    { url: "https://museu.vercel.app/api/other" },
  ])("rejects invalid event %j", (patch) => {
    expect(() => validate({ ...event, ...patch })).toThrow();
  });
});
