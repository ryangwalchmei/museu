import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import {
  AdminRequestError,
  isCollectionRecord,
  verifyAdminSession,
} from "lib/admin/client";
import type { CollectionRecord } from "lib/admin/types";

async function fetchCollections(signal: AbortSignal) {
  await verifyAdminSession(signal, "read:collections");
  const response = await fetch("/api/v1/collections", {
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });
  if (response.status === 401)
    throw new AdminRequestError("Sua sessão expirou.", 401);
  if (!response.ok)
    throw new AdminRequestError(
      "Não foi possível carregar as coleções. Tente novamente.",
      response.status,
    );
  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every(isCollectionRecord))
    throw new Error("Resposta inválida.");
  return data;
}

export default function useCollections(enabled: boolean) {
  const { replace } = useRouter();
  const [collections, setCollections] = useState<CollectionRecord[]>([]);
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
    void fetchCollections(signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setCollections(data);
        setLastUpdated(Date.now());
        setError("");
      })
      .catch(async (failure: unknown) => {
        if (controller.signal.aborted) return;
        setCollections([]);
        if (failure instanceof AdminRequestError && failure.status === 401) {
          await replace("/auth/login");
          return;
        }
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível carregar as coleções. Confira sua conexão e tente novamente.",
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
  return { collections, loading, error, reload, lastUpdated };
}
