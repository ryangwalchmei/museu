import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import { isMediaRecord, mediaResponseError } from "lib/admin/media";
import type { MediaRecord } from "lib/admin/types";

export default function useMedia(enabled: boolean) {
  const { replace } = useRouter();
  const [media, setMedia] = useState<MediaRecord[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const load = useCallback(() => {
    if (!enabled) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    async function request() {
      await verifyAdminSession(signal, "read:media");
      // An explicit empty search is required by the current input validator.
      const response = await fetch("/api/v1/media?search=", {
        credentials: "same-origin",
        cache: "no-store",
        signal,
      });
      if (!response.ok)
        throw await mediaResponseError(
          response,
          "Não foi possível carregar as mídias.",
        );
      const data: unknown = await response.json();
      if (!Array.isArray(data) || !data.every(isMediaRecord))
        throw new Error("Resposta inválida.");
      if (!controller.signal.aborted) {
        setMedia(data);
        setLastUpdated(Date.now());
        setError("");
      }
    }
    void request()
      .catch(async (failure: unknown) => {
        if (controller.signal.aborted) return;
        setMedia([]);
        if (failure instanceof AdminRequestError && failure.status === 401) {
          await replace("/auth/login");
          return;
        }
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível carregar as mídias. Confira sua conexão e tente novamente.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
  }, [enabled, replace]);

  useEffect(() => {
    load();
    return () => controllerRef.current?.abort();
  }, [load]);
  function reload() {
    if (!enabled || loading) return;
    setLoading(true);
    setError("");
    load();
  }
  return { media, loading, error, reload, lastUpdated };
}
