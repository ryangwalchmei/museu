import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import { entryResponseError, isLoan, type LoanView } from "lib/admin/loans";

export const LOAN_PAGE_SIZE = 8;

export default function useLoans(
  enabled: boolean,
  search: string,
  status: string,
  direction: string,
  page: number,
) {
  const { replace } = useRouter();
  const [result, setResult] = useState<{
    items: LoanView[];
    key: string;
    error: string;
  }>({ items: [], key: "", error: "" });
  const [version, setVersion] = useState(0);
  const key = JSON.stringify([search, status, direction, page, version]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    async function load() {
      await verifyAdminSession(signal, "read:loans");
      const query = new URLSearchParams({
        search,
        limit: String(LOAN_PAGE_SIZE + 1),
        offset: String((page - 1) * LOAN_PAGE_SIZE),
      });
      if (status) query.set("status", status);
      if (direction) query.set("direction", direction);
      const response = await fetch(`/api/v1/loans?${query}`, {
        credentials: "same-origin",
        cache: "no-store",
        signal,
      });
      if (!response.ok) throw await entryResponseError(response);
      const items: unknown = await response.json();
      if (!Array.isArray(items) || !items.every(isLoan))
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
            : "Não foi possível carregar os empréstimos. Tente novamente.",
      });
    });
    return () => controller.abort();
  }, [enabled, search, status, direction, page, key, replace]);

  return {
    items: result.items.slice(0, LOAN_PAGE_SIZE),
    hasNext: result.items.length > LOAN_PAGE_SIZE,
    loading: enabled && result.key !== key,
    error: result.key === key ? result.error : "",
    reload: () => setVersion((value) => value + 1),
  };
}
