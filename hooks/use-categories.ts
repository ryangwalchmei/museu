import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import {
  AdminRequestError,
  isCategoryRecord,
  verifyAdminSession,
} from "lib/admin/client";
import type { CategoryRecord } from "lib/admin/types";

async function fetchCategories(signal: AbortSignal) {
  await verifyAdminSession(signal, "read:categories");
  const response = await fetch("/api/v1/categories", {
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });
  if (response.status === 401)
    throw new AdminRequestError("Sua sessão expirou.", 401);
  if (!response.ok)
    throw new AdminRequestError(
      "Não foi possível carregar as categorias. Tente novamente.",
      response.status,
    );
  const data: unknown = await response.json();
  if (!Array.isArray(data) || !data.every(isCategoryRecord))
    throw new Error("Resposta inválida.");
  return data;
}

export default function useCategories(enabled: boolean) {
  const { replace } = useRouter();
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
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
    void fetchCategories(signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setCategories(data);
        setError("");
      })
      .catch(async (failure: unknown) => {
        if (controller.signal.aborted) return;
        setCategories([]);
        if (failure instanceof AdminRequestError && failure.status === 401) {
          await replace("/auth/login");
          return;
        }
        setError(
          failure instanceof AdminRequestError
            ? failure.message
            : "Não foi possível carregar as categorias. Confira sua conexão e tente novamente.",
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
    setLoading(true);
    setError("");
    load();
  }
  return { categories, loading, error, reload };
}
