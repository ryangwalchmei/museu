import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError } from "lib/admin/client";
import { entryResponseError } from "lib/admin/entry-records";
import {
  isEntryItem,
  type EntryItemView,
  type EntryItemOption,
} from "lib/admin/entry-items";

export default function useEntryItems(
  entryId: string,
  canRead: boolean,
  canReadCatalog: boolean,
) {
  const { replace } = useRouter();
  const [version, setVersion] = useState(0);
  const key = `${entryId}:${version}`;
  const [result, setResult] = useState<{
    key: string;
    items: EntryItemView[];
    error: string;
  }>({ key: "", items: [], error: "" });
  const [catalog, setCatalog] = useState<{
    items: EntryItemOption[];
    ready: boolean;
    error: string;
  }>({ items: [], ready: false, error: "" });
  useEffect(() => {
    if (!canRead) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    async function load() {
      const response = await fetch(
        `/api/v1/entry_items?entry_id=${encodeURIComponent(entryId)}&include_voided=true`,
        { credentials: "same-origin", cache: "no-store", signal },
      );
      if (!response.ok) throw await entryResponseError(response);
      const items: unknown = await response.json();
      if (!Array.isArray(items) || !items.every(isEntryItem)) throw new Error();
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
            : "Não foi possível carregar os itens da entrada.",
      });
    });
    return () => controller.abort();
  }, [entryId, canRead, key, replace]);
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
            typeof item.id === "string" &&
            typeof item.title === "string" &&
            typeof item.record_code === "string" &&
            typeof item.is_active === "boolean",
        )
      )
        throw new Error();
      if (!controller.signal.aborted)
        setCatalog({ items, ready: true, error: "" });
    }
    void load().catch(() => {
      if (!controller.signal.aborted)
        setCatalog({
          items: [],
          ready: false,
          error:
            "Não foi possível consultar o catálogo. Os vínculos continuam disponíveis abaixo.",
        });
    });
    return () => controller.abort();
  }, [canRead, canReadCatalog, version]);
  return {
    items: result.key === key ? result.items : [],
    loading: canRead && result.key !== key,
    error: result.key === key ? result.error : "",
    catalog,
    reload: () => setVersion((value) => value + 1),
  };
}
