import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError } from "lib/admin/client";
import { entryResponseError } from "lib/admin/entry-records";
import {
  isLoanItem,
  type LoanItemView,
  type LoanItemOption,
} from "lib/admin/loan-items";

export default function useLoanItems(
  loanId: string,
  canRead: boolean,
  canReadCatalog: boolean,
) {
  const { replace } = useRouter();
  const [version, setVersion] = useState(0);
  const key = `${loanId}:${version}`;
  const [result, setResult] = useState<{
    key: string;
    items: LoanItemView[];
    error: string;
  }>({ key: "", items: [], error: "" });
  const [catalog, setCatalog] = useState<{
    items: LoanItemOption[];
    key: string;
    error: string;
  }>({ items: [], key: "", error: "" });
  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    async function load() {
      const response = await fetch(
        `/api/v1/loan_items?loan_id=${encodeURIComponent(loanId)}&include_voided=true`,
        { credentials: "same-origin", cache: "no-store", signal },
      );
      if (!response.ok) throw await entryResponseError(response);
      const items: unknown = await response.json();
      if (!Array.isArray(items) || !items.every(isLoanItem)) throw new Error();
      if (!controller.signal.aborted) setResult({ key, items, error: "" });
    }
    void load().catch((error) => {
      if (controller.signal.aborted) return;
      if (error instanceof AdminRequestError && error.status === 401)
        void replace("/auth/login");
      setResult({
        key,
        items: [],
        error:
          error instanceof AdminRequestError
            ? error.message
            : "Não foi possível carregar os itens do empréstimo.",
      });
    });
    return () => controller.abort();
  }, [loanId, canRead, key, replace]);
  useEffect(() => {
    if (!canRead || !canReadCatalog) return;
    const controller = new AbortController();
    async function load() {
      const response = await fetch(
        "/api/v1/collection_items?include_inactive=true",
        {
          credentials: "same-origin",
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        },
      );
      if (!response.ok) throw await entryResponseError(response);
      const items: unknown = await response.json();
      if (
        !Array.isArray(items) ||
        !items.every(
          (item) =>
            item &&
            typeof item === "object" &&
            typeof item.id === "string" &&
            typeof item.title === "string" &&
            typeof item.record_code === "string" &&
            typeof item.is_active === "boolean",
        )
      )
        throw new Error();
      if (!controller.signal.aborted) setCatalog({ items, key, error: "" });
    }
    void load().catch(() => {
      if (!controller.signal.aborted)
        setCatalog({
          items: [],
          key,
          error:
            "Não foi possível consultar o catálogo. Os vínculos continuam disponíveis abaixo.",
        });
    });
    return () => controller.abort();
  }, [canRead, canReadCatalog, key]);
  return {
    items: result.key === key ? result.items : [],
    loading: canRead && result.key !== key,
    error: result.key === key ? result.error : "",
    catalog: {
      items: canReadCatalog && catalog.key === key ? catalog.items : [],
      ready: canReadCatalog && catalog.key === key && !catalog.error,
      error: canReadCatalog && catalog.key === key ? catalog.error : "",
    },
    reload: () => setVersion((value) => value + 1),
  };
}
