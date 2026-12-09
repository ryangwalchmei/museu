import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  entryResponseError,
  isExhibition,
  type ExhibitionView,
} from "lib/admin/exhibitions";

export const EXHIBITION_PAGE_SIZE = 8;

export default function useExhibitions(
  enabled: boolean,
  search: string,
  status: string,
  type: string,
  page: number,
) {
  const { replace } = useRouter();
  const [result, setResult] = useState<{
    items: ExhibitionView[];
    key: string;
    error: string;
  }>({ items: [], key: "", error: "" });
  const [version, setVersion] = useState(0);
  const key = JSON.stringify([search, status, type, page, version]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    async function load() {
      await verifyAdminSession(signal, "read:exhibitions");
      const query = new URLSearchParams({
        search,
        limit: String(EXHIBITION_PAGE_SIZE + 1),
        offset: String((page - 1) * EXHIBITION_PAGE_SIZE),
      });
      if (status) query.set("status", status);
      if (type) query.set("exhibition_type", type);
      const response = await fetch(`/api/v1/exhibitions?${query}`, {
        credentials: "same-origin",
        cache: "no-store",
        signal,
      });
      if (!response.ok) throw await entryResponseError(response);
      const items: unknown = await response.json();
      if (!Array.isArray(items) || !items.every(isExhibition))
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
            : "Não foi possível carregar as exposições. Tente novamente.",
      });
    });
    return () => controller.abort();
  }, [enabled, search, status, type, page, key, replace]);

  return {
    items: result.items.slice(0, EXHIBITION_PAGE_SIZE),
    hasNext: result.items.length > EXHIBITION_PAGE_SIZE,
    loading: enabled && result.key !== key,
    error: result.key === key ? result.error : "",
    reload: () => setVersion((value) => value + 1),
  };
}
