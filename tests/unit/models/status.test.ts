import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";

const query =
  jest.fn<
    (...args: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>
  >();
const end = jest.fn<() => Promise<void>>();
const getNewClient =
  jest.fn<() => Promise<{ query: typeof query; end: typeof end }>>();
const verifyEmail = jest.fn<() => Promise<void>>();
const verifyStorage = jest.fn<() => Promise<void>>();

jest.unstable_mockModule("infra/database", () => ({
  default: { getNewClient },
}));
jest.unstable_mockModule("infra/email", () => ({
  default: { verify: verifyEmail },
}));
jest.unstable_mockModule("infra/storage", () => ({
  default: { verify: verifyStorage },
}));

const originalEnvironment = { ...process.env };
beforeEach(() => {
  jest.resetModules();
  jest.resetAllMocks();
  process.env.EMAIL_SMTP_HOST = "test.invalid";
  process.env.EMAIL_SMTP_PORT = "1025";
  process.env.STORAGE_BUCKET = "status-test";
  process.env.STORAGE_REGION = "test-region";
  process.env.STORAGE_ACCESS_KEY_ID = "test";
  process.env.STORAGE_SECRET_ACCESS_KEY = "test";
  getNewClient.mockResolvedValue({ query, end });
  query.mockResolvedValue({
    rows: [{ version: "16.6", max_connections: 100, opened_connections: 1 }],
  });
  end.mockResolvedValue();
  verifyEmail.mockResolvedValue();
  verifyStorage.mockResolvedValue();
});
afterEach(() => {
  process.env = { ...originalEnvironment };
});

describe("Infrastructure status", () => {
  test("Checks services once for concurrent requests and reuses the snapshot", async () => {
    const { default: status } = await import("models/status");
    const [first, second] = await Promise.all([
      status.getStatus(),
      status.getStatus(),
    ]);
    expect(first.status).toBe("operational");
    expect(second).toEqual(first);
    expect(await status.getStatus()).toEqual(first);
    expect(verifyEmail).toHaveBeenCalledTimes(1);
    expect(verifyStorage).toHaveBeenCalledTimes(1);
    expect(end).toHaveBeenCalledTimes(1);
    const now = jest.spyOn(Date, "now").mockReturnValue(Date.now() + 31000);
    await status.getStatus();
    expect(verifyStorage).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });

  test("Reports database failure while preserving the other checks without leaking errors", async () => {
    getNewClient.mockRejectedValue(new Error("secret database address"));
    const { default: status } = await import("models/status");
    const result = await status.getStatus();
    expect(result.status).toBe("degraded");
    expect(result.dependencies.database).toEqual({
      status: "unavailable",
      response_time_ms: expect.any(Number),
    });
    expect(result.dependencies.email.status).toBe("operational");
    expect(result.dependencies.storage.status).toBe("operational");
    expect(JSON.stringify(result)).not.toContain("secret");
    expect(await status.findViewer("a".repeat(96))).toEqual({ features: [] });
  });

  test("Reports SMTP failure independently", async () => {
    verifyEmail.mockRejectedValue(new Error("secret SMTP credentials"));
    const { default: status } = await import("models/status");
    const result = await status.getStatus();
    expect(result.status).toBe("degraded");
    expect(result.dependencies.email).toEqual({
      status: "unavailable",
      response_time_ms: expect.any(Number),
    });
    expect(result.dependencies.database.status).toBe("operational");
    expect(result.dependencies.storage.status).toBe("operational");
  });

  test("Reports storage permission or connection failure independently", async () => {
    verifyStorage.mockRejectedValue(new Error("secret bucket"));
    const { default: status } = await import("models/status");
    const result = await status.getStatus();
    expect(result.status).toBe("degraded");
    expect(result.dependencies.storage).toEqual({
      status: "unavailable",
      response_time_ms: expect.any(Number),
    });
    expect(result.dependencies.database.status).toBe("operational");
    expect(result.dependencies.email.status).toBe("operational");
  });

  test("Does not report missing configuration as operational", async () => {
    delete process.env.EMAIL_SMTP_HOST;
    delete process.env.STORAGE_BUCKET;
    const { default: status } = await import("models/status");
    const result = await status.getStatus();
    expect(result.status).toBe("degraded");
    expect(verifyEmail).not.toHaveBeenCalled();
    expect(verifyStorage).not.toHaveBeenCalled();
  });

  test("Treats invalid and expired sessions as public and does not cache permissions", async () => {
    const { default: status } = await import("models/status");
    expect(await status.findViewer("invalid")).toEqual({ features: [] });
    expect(getNewClient).not.toHaveBeenCalled();
    query.mockResolvedValueOnce({ rows: [{ features: ["read:status:all"] }] });
    expect(await status.findViewer("a".repeat(96))).toEqual({
      features: ["read:status:all"],
    });
    query.mockResolvedValueOnce({ rows: [] });
    expect(await status.findViewer("a".repeat(96))).toEqual({ features: [] });
    expect(end).toHaveBeenCalledTimes(2);
  });
});
