import { afterEach, beforeEach, describe, expect, test } from "@jest/globals";
import type { IncomingMessage } from "node:http";
import requestDevice from "infra/session-device";
import { deviceTitle } from "lib/session-device";

const chrome =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const android =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36";
const safari =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const ipad =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
function request(
  ua = chrome,
  ip = "127.0.0.1",
  headers: Record<string, string> = {},
) {
  return {
    headers: { "user-agent": ua, ...headers },
    socket: { remoteAddress: ip },
  } as Pick<IncomingMessage, "headers" | "socket">;
}
const originalVercel = process.env.VERCEL;
beforeEach(() => {
  delete process.env.VERCEL;
});
afterEach(() => {
  if (originalVercel === undefined) delete process.env.VERCEL;
  else process.env.VERCEL = originalVercel;
});

describe("Session device metadata", () => {
  test("recognizes browser/OS without claiming a precise Windows version", () => {
    const device = requestDevice(request());
    expect(device).toMatchObject({
      browser: "Chrome",
      browser_version: "143.0.0.0",
      os: "Windows",
      os_version: null,
      type: "desktop",
      model: null,
      ip: null,
      location: null,
    });
    expect(deviceTitle(device)).toBe("Chrome no Windows");
  });
  test("does not mistake reduced Android UA placeholders for actual version/model", () => {
    expect(requestDevice(request(android))).toMatchObject({
      browser: "Chrome",
      os: "Android",
      type: "mobile",
      model: null,
      os_version: null,
    });
    expect(
      requestDevice(request(android), {
        model: "SM-S928B",
        platform_version: "15.0.0",
      }),
    ).toMatchObject({ model: "SM-S928B", os_version: "15.0.0" });
  });
  test("identifies iPhone and iPad in desktop mode using optional browser hints", () => {
    expect(requestDevice(request(safari))).toMatchObject({
      browser: "Safari",
      os: "iOS",
      type: "mobile",
      model: "iPhone",
    });
    expect(requestDevice(request(ipad), { ipad: true })).toMatchObject({
      browser: "Safari",
      os: "iPadOS",
      type: "tablet",
      model: "iPad",
      os_version: null,
    });
  });
  test.each([
    undefined,
    null,
    [],
    "invalid",
    { model: "a".repeat(101), platform_version: 123 },
    { model: "bad\u0000model" },
  ])("handles missing/malformed hints: %j", (hints) => {
    expect(requestDevice(request(chrome), hints)).toMatchObject({
      browser: "Chrome",
      model: null,
    });
  });
  test("unknown clients remain unknown", () => {
    const device = requestDevice(request(""));
    expect(device).toMatchObject({
      browser: null,
      os: null,
      type: null,
      model: null,
    });
    expect(deviceTitle(device)).toBe("Dispositivo não identificado");
  });
  test.each([
    "127.0.0.1",
    "10.1.2.3",
    "192.168.1.10",
    "172.16.0.1",
    "100.64.0.1",
    "::1",
    "::ffff:192.168.1.1",
    "fc00::1",
    "fe80::1",
    "invalid",
  ])("does not label a private/invalid IP as public: %s", (ip) => {
    expect(requestDevice(request(chrome, ip)).ip).toBeNull();
  });
  test("ignores spoofed proxy headers outside trusted hosting", () => {
    expect(
      requestDevice(
        request(chrome, "8.8.8.8", {
          "x-forwarded-for": "1.1.1.1",
          "x-vercel-forwarded-for": "1.1.1.1",
          "x-vercel-ip-city": "Fortaleza",
          "x-vercel-ip-country": "BR",
        }),
      ),
    ).toMatchObject({ ip: "8.8.8.8", location: null });
  });
  test("reads trusted deployment headers and decodes location without external lookups", () => {
    process.env.VERCEL = "1";
    expect(
      requestDevice(
        request(chrome, "127.0.0.1", {
          "x-forwarded-for": "8.8.8.8",
          "x-vercel-forwarded-for": "1.1.1.1",
          "x-vercel-ip-city": "S%C3%A3o%20Paulo",
          "x-vercel-ip-country": "BR",
          "x-vercel-ip-country-region": "SP",
        }),
      ),
    ).toMatchObject({
      ip: "1.1.1.1",
      location: { city: "São Paulo", region: "SP", country: "BR" },
    });
  });
  test("accepts public IPv6 and drops malformed locations", () => {
    process.env.VERCEL = "1";
    expect(
      requestDevice(
        request(chrome, "127.0.0.1", {
          "x-vercel-forwarded-for": "2001:4860:4860::8888",
          "x-vercel-ip-city": "%malformed",
          "x-vercel-ip-country": "invalid",
          "x-vercel-ip-country-region": "invalid",
        }),
      ),
    ).toMatchObject({ ip: "2001:4860:4860::8888", location: null });
  });
});
