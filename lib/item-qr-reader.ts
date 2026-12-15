import { loginReturnPath } from "lib/login-return";

export function itemQrDestination(
  value: string,
  origin: string,
): string | null {
  try {
    const url = new URL(value);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.origin !== origin ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      return null;
    }

    const path = loginReturnPath(url.pathname);
    // Reject URL normalization tricks, whitespace and encoded path segments.
    return path !== "/" && value === `${origin}${path}` ? path : null;
  } catch {
    return null;
  }
}

export function cameraErrorMessage(error: unknown): string {
  const message =
    error instanceof Error ? `${error.name} ${error.message}` : String(error);
  if (/NotAllowed|Permission|denied/i.test(message)) {
    return "O acesso à câmera foi negado. Permita o uso da câmera nas configurações do navegador e tente novamente, ou busque pelo código de registro.";
  }
  if (/NotFound|DevicesNotFound|not found|no camera/i.test(message)) {
    return "Nenhuma câmera foi encontrada. Conecte uma câmera ou busque pelo código de registro.";
  }
  if (/NotReadable|TrackStart|in use|Could not start/i.test(message)) {
    return "Não foi possível iniciar a câmera. Feche outros aplicativos que possam estar usando a câmera e tente novamente.";
  }
  return "Não foi possível abrir a câmera. Verifique a permissão do navegador e tente novamente, ou busque pelo código de registro.";
}
