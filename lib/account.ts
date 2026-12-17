import type { SessionDevice } from "./session-device";

export interface AccountSession {
  id: string;
  created_at: string;
  expires_at: string;
  is_current: boolean;
  last_seen_at: string | null;
  display_name: string | null;
  device: SessionDevice | null;
}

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
