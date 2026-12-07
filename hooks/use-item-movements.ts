import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError } from "lib/admin/client";
import { entryResponseError } from "lib/admin/entry-records";
import {
  isItemMovement,
  type ItemMovementView,
} from "lib/admin/item-movements";

export default function useItemMovements(itemId: string, enabled: boolean) {
  const { replace } = useRouter();
  const [version, setVersion] = useState(0);
  const key = `${itemId}:${version}`;
  const [result, setResult] = useState<{
    key: string;
    items: ItemMovementView[];
    error: string;
  }>({ key: "", items: [], error: "" });

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function load() {
      const response = await fetch(
        `/api/v1/item_movements?item_id=${encodeURIComponent(itemId)}&include_voided=true`,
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
      const data: unknown = await response.json();
      if (!Array.isArray(data) || !data.every(isItemMovement))
        throw new Error("Resposta inválida.");
      if (!controller.signal.aborted)
        setResult({ key, items: data, error: "" });
    }
    void load().catch((failure) => {
      if (controller.signal.aborted) return;
      if (failure instanceof AdminRequestError && failure.status === 401)
        void replace("/auth/login");
      setResult({
        key,
        items: [],
        error:
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível consultar as movimentações. Tente novamente.",
      });
    });
    return () => controller.abort();
  }, [itemId, enabled, key, replace]);

  return {
    items: result.key === key ? result.items : [],
    loading: enabled && result.key !== key,
    error: result.key === key ? result.error : "",
    reload: () => setVersion((current) => current + 1),
  };
}
