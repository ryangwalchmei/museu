export interface SessionDevice {
  browser: string | null;
  browser_version: string | null;
  os: string | null;
  os_version: string | null;
  type: "desktop" | "mobile" | "tablet" | "other" | null;
  model: string | null;
  ip: string | null;
  location: {
    city: string | null;
    region: string | null;
    country: string | null;
  } | null;
}

export function deviceTitle(device: SessionDevice | null) {
  if (device?.browser && device.os) return `${device.browser} no ${device.os}`;
  return device?.browser ?? device?.os ?? "Dispositivo não identificado";
}

export function deviceType(type: SessionDevice["type"] | undefined) {
  return type
    ? {
        desktop: "Computador",
        mobile: "Celular",
        tablet: "Tablet",
        other: "Outro dispositivo",
      }[type]
    : "Tipo não identificado";
}
