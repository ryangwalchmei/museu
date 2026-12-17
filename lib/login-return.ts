// Only explicitly allowed local pages can resume navigation after authentication.
export function loginReturnPath(value: unknown): string {
  if (value === "/conta") return "/conta";
  if (
    typeof value === "string" &&
    value === value.trim() &&
    /^\/q\/item\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value,
    )
  ) {
    return value.toLowerCase();
  }

  return "/";
}
