import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/router";
import { AdminRequestError, verifyAdminSession } from "lib/admin/client";
import {
  isInvitationRecord,
  type InvitationRecord,
} from "lib/admin/invitations";

export default function useInvitations(enabled: boolean, page: number) {
  const { replace } = useRouter();
  const [items, setItems] = useState<InvitationRecord[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    async function load() {
      setLoading(true);
      setError("");
      setItems([]);
      try {
        await verifyAdminSession(signal, "create:user");
        const response = await fetch(
          `/api/v1/user-invitations?limit=11&offset=${page * 10}`,
          {
            credentials: "same-origin",
            cache: "no-store",
            signal,
          },
        );
        if (!response.ok)
          throw new AdminRequestError(
            "Não foi possível consultar os convites.",
            response.status,
          );
        const data: unknown = await response.json();
        if (!Array.isArray(data) || !data.every(isInvitationRecord))
          throw new Error("Resposta inválida.");
        if (!controller.signal.aborted) setItems(data);
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure instanceof AdminRequestError && failure.status === 401) {
          await replace("/auth/login");
          return;
        }
        setError(
          "Não foi possível consultar os convites. Verifique sua conexão e suas permissões e tente novamente.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [enabled, page, revision, replace]);

  return {
    items: items.slice(0, 10),
    hasNext: items.length > 10,
    loading,
    error,
    reload,
  };
}
