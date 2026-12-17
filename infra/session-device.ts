import { BlockList, isIP } from "node:net";
import type { IncomingMessage } from "node:http";
import UAParser from "ua-parser-js";
import type { SessionDevice } from "lib/session-device";

const privateNetworks = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.168.0.0", 16],
  ["224.0.0.0", 3],
] as const)
  privateNetworks.addSubnet(address, prefix, "ipv4");
for (const [address, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
] as const)
  privateNetworks.addSubnet(address, prefix, "ipv6");

function text(value: unknown, max = 100): string | null {
  if (
    typeof value !== "string" ||
    value.length > max ||
    /[\u0000-\u001f\u007f]/.test(value)
  )
    return null;
  return value.trim() || null;
}
function publicIP(value: string | undefined) {
  const ip = value?.replace(/^::ffff:/i, "");
  const family = ip && isIP(ip);
  return ip &&
    family &&
    !privateNetworks.check(ip, family === 4 ? "ipv4" : "ipv6")
    ? ip
    : null;
}

// Informational data only: never use browser claims to authorize a request.
export default function requestDevice(
  request: Pick<IncomingMessage, "headers" | "socket">,
  hints?: unknown,
): SessionDevice {
  const header = (name: string) =>
    typeof request.headers[name] === "string"
      ? (request.headers[name] as string)
      : undefined;
  const ua = header("user-agent")?.slice(0, 500) ?? "";
  const parsed = new UAParser(ua).getResult();
  const extra =
    hints && typeof hints === "object" && !Array.isArray(hints)
      ? (hints as Record<string, unknown>)
      : {};
  let os = text(parsed.os.name);
  let model = text(extra.model) ?? text(parsed.device.model);
  let osVersion = text(extra.platform_version) ?? text(parsed.os.version);
  // Chromium's reduced Android UA uses a generic version/model, not the actual device.
  if (/Android 10; K\)/.test(ua)) {
    model = text(extra.model);
    osVersion = text(extra.platform_version);
  }
  // Windows 10 and 11 share the same legacy UA. Don't present that as an exact version.
  if (os === "Windows") osVersion = null;
  let type: SessionDevice["type"] =
    parsed.device.type === "mobile" || parsed.device.type === "tablet"
      ? parsed.device.type
      : parsed.device.type
        ? "other"
        : os
          ? "desktop"
          : null;
  if (extra.mobile === true && !parsed.device.type) type = "mobile";
  if (extra.ipad === true && os === "Mac OS") {
    os = "iPadOS";
    osVersion = null;
    model = "iPad";
    type = "tablet";
  }

  // Only the deployment's trusted ingress may provide proxy IP/geolocation headers.
  // https://vercel.com/docs/headers/request-headers
  const vercel = process.env.VERCEL === "1";
  const ip = publicIP(
    vercel
      ? (header("x-vercel-forwarded-for") ?? header("x-forwarded-for"))
      : request.socket.remoteAddress,
  );
  let location: SessionDevice["location"] = null;
  if (vercel && ip) {
    let city: string | null = null;
    try {
      city = text(decodeURIComponent(header("x-vercel-ip-city") ?? ""));
    } catch {
      /* Missing or malformed metadata must not prevent login. */
    }
    const rawCountry = header("x-vercel-ip-country");
    const country =
      rawCountry && /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : null;
    const region = text(header("x-vercel-ip-country-region"), 3);
    if (city || region || country) location = { city, region, country };
  }
  return {
    browser:
      text(parsed.browser.name)
        ?.replace(/^(Mobile Safari)$/, "Safari")
        .replace(/^Chrome Headless$/, "Chrome") ?? null,
    browser_version: text(parsed.browser.version),
    os,
    os_version: osVersion,
    type,
    model,
    ip,
    location,
  };
}
