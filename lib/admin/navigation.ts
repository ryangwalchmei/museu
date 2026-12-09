/** Return only to this module, never to a user-supplied external destination. */
export function adminReturnPath(value: unknown, fallback: string): string {
  if (typeof value !== "string" || value.includes("\\")) return fallback;
  try {
    const target = new URL(value, "https://admin.invalid");
    if (
      target.origin !== "https://admin.invalid" ||
      (target.pathname !== fallback &&
        !target.pathname.startsWith(`${fallback}/`))
    )
      return fallback;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return fallback;
  }
}

export function withAdminReturn(href: string, returnTo: string): string {
  const url = new URL(href, "https://admin.invalid");
  url.searchParams.set("retorno", returnTo);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function savedAdminPath(
  base: string,
  id: string,
  returnTo: unknown,
  notice: string,
): string {
  const url = new URL(adminReturnPath(returnTo, base), "https://admin.invalid");
  url.searchParams.set("consulta", id);
  url.searchParams.set(notice, id);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function adminContextReturn(value: unknown, fallback: string): string {
  for (const base of [
    "/admin/pecas",
    "/admin/entradas",
    "/admin/aquisicoes",
    "/admin/emprestimos",
  ]) {
    const path = adminReturnPath(value, base);
    if (path === value) return path;
  }
  return fallback;
}
