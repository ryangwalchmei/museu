import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  entryResponseError,
  isAcquisition,
  type AcquisitionView,
} from "lib/admin/acquisitions";

export const ACQUISITION_PAGE_SIZE = 8;

export default function useAcquisitions(
  enabled: boolean,
  search: string,
  status: string,
  reason: string,
  page: number,
) {
  const { replace } = useRouter();
  const [result, setResult] = useState<{
    items: AcquisitionView[];
    key: string;
    error: string;
  }>({ items: [], key: "", error: "" });
  const [version, setVersion] = useState(0);
  const key = JSON.stringify([search, status, reason, page, version]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    async function load() {
      await verifyAdminSession(signal, "read:acquisitions");
      const query = new URLSearchParams({
        search,
        limit: String(ACQUISITION_PAGE_SIZE + 1),
        offset: String((page - 1) * ACQUISITION_PAGE_SIZE),
      });
      if (status) query.set("status", status);
      if (reason) query.set("method", reason);
      const response = await fetch(`/api/v1/acquisitions?${query}`, {
        credentials: "same-origin",
        cache: "no-store",
        signal,
      });
      if (!response.ok) throw await entryResponseError(response);
      const items: unknown = await response.json();
      if (!Array.isArray(items) || !items.every(isAcquisition))
        throw new Error("Resposta inválida.");
      if (!controller.signal.aborted) setResult({ items, key, error: "" });
    }
    void load().catch((error: unknown) => {
      if (controller.signal.aborted) return;
      if (error instanceof AdminRequestError && error.status === 401)
        void replace("/auth/login");
      setResult({
        items: [],
        key,
        error:
          error instanceof AdminRequestError
            ? error.message
            : "Não foi possível carregar as aquisições. Tente novamente.",
      });
    });
    return () => controller.abort();
  }, [enabled, search, status, reason, page, key, replace]);

  return {
    items: result.items.slice(0, ACQUISITION_PAGE_SIZE),
    hasNext: result.items.length > ACQUISITION_PAGE_SIZE,
    loading: enabled && result.key !== key,
    error: result.key === key ? result.error : "",
    reload: () => setVersion((value) => value + 1),
  };
}
