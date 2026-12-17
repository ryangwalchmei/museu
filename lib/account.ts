export interface AccountProfile {
  id: string;
  username: string;
  email: string;
  email_verified_at: string | null;
  phone: string | null;
  address: string | null;
  avatar_url: string | null;
  created_at: string;
  password_changed_at: string;
  status: "active";
  role: string | null;
  permissions: {
    code: string;
    name: string;
    description: string;
    module: string;
    kind: string;
  }[];
}

export async function accountFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`/api/v1/account${path}`, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
    signal: options.signal ?? AbortSignal.timeout(30000),
  });
  const result = await response.json().catch(() => null);
  if (response.status === 401 || response.status === 403) {
    window.location.assign("/auth/login?retorno=%2Fconta");
    throw new Error("Sua sessão expirou. Entre novamente.");
  }
  if (!response.ok)
    throw new Error(
      result?.message ?? "Não foi possível concluir. Tente novamente.",
    );
  return result as T;
}
