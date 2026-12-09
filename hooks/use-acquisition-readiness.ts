import { useEffect, useState } from "react";
import { isEntryItem } from "lib/admin/entry-items";
import { isEntryRecord } from "lib/admin/entry-records";
import type { AcquisitionItemView } from "lib/admin/acquisition-items";

type Check = {
  linkId: string;
  entryId?: string;
  message: string;
  blocked: boolean;
};

export default function useAcquisitionReadiness(
  items: AcquisitionItemView[],
  enabled: boolean,
) {
  // The primitive key prevents a fetch loop when a parent filters its items.
  const key = items
    .filter((item) => !item.voided_at && item.entry_item_id)
    .map((item) => `${item.id}:${item.entry_item_id}:${item.item_id}`)
    .sort()
    .join(",");
  const [result, setResult] = useState<{ key: string; checks: Check[] }>({
    key: "",
    checks: [],
  });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!enabled || !key) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    async function get(path: string): Promise<unknown> {
      const response = await fetch(path, {
        credentials: "same-origin",
        cache: "no-store",
        signal,
      });
      if (!response.ok) throw new Error();
      return response.json();
    }
    void Promise.all(
      key.split(",").map(async (value): Promise<Check> => {
        const [linkId, entryItemId, itemId] = value.split(":");
        try {
          const link = await get(`/api/v1/entry_items/${entryItemId}`);
          if (!isEntryItem(link)) throw new Error();
          const entry = await get(`/api/v1/entry_records/${link.entry_id}`);
          if (!isEntryRecord(entry)) throw new Error();
          const valid =
            !link.voided_at &&
            link.outcome === "pending" &&
            link.item_id === itemId &&
            !entry.voided_at &&
            entry.status === "open" &&
            !!entry.received_at &&
            Date.parse(entry.received_at) <= Date.now();
          return {
            linkId,
            entryId: entry.id,
            blocked: !valid,
            message: valid
              ? `${entry.entry_number}: recebimento confirmado e vínculo pendente.`
              : `${entry.entry_number}: confirme o recebimento e confira se o vínculo está pendente e válido.`,
          };
        } catch {
          return {
            linkId,
            blocked: false,
            message:
              "Não foi possível verificar a entrada. A validação será feita ao aprovar; tente atualizar a conferência.",
          };
        }
      }),
    ).then((checks) => {
      if (!controller.signal.aborted) setResult({ key, checks });
    });
    return () => controller.abort();
  }, [key, enabled, version]);
  return {
    checks: enabled && result.key === key ? result.checks : [],
    loading: enabled && !!key && result.key !== key,
    reload: () => {
      setResult({ key: "", checks: [] });
      setVersion((value) => value + 1);
    },
  };
}
