import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import { isCollectionItemRecord } from "lib/admin/collection-items";
import type { CollectionItemRecord } from "lib/admin/types";

async function fetchCollectionItems(signal: AbortSignal) {
  await verifyAdminSession(signal, "read:collection_items");
  const response = await fetch("/api/v1/collection_items", {
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });
  if (response.status === 401)
    throw new AdminRequestError("Sua sessão expirou.", 401);
  if (!response.ok)
    throw new AdminRequestError(
      "Não foi possível carregar os itens. Tente novamente.",
      response.status,
    );
  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every(isCollectionItemRecord))
    throw new Error("Resposta inválida.");
  return data;
}

export default function useCollectionItems(enabled: boolean) {
  const { replace } = useRouter();
  const [collectionItems, setCollectionItems] = useState<
    CollectionItemRecord[]
  >([]);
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
    void fetchCollectionItems(signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setCollectionItems(data);
        setLastUpdated(Date.now());
        setError("");
      })
      .catch(async (failure: unknown) => {
        if (controller.signal.aborted) return;
        setCollectionItems([]);
        if (failure instanceof AdminRequestError && failure.status === 401) {
          await replace("/auth/login");
          return;
        }
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível carregar os itens. Confira sua conexão e tente novamente.",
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
  return { collectionItems, loading, error, reload, lastUpdated };
}
