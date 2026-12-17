import { recordSearchTerms } from "lib/admin/option-search";
import { useEffect, useState } from "react";
import { isEntryRecord, entryStatusLabels } from "lib/admin/entry-records";
import { isEntryItem, type EntryItemView } from "lib/admin/entry-items";

// Load only entries for the selected catalogue item; never silently pick one.
export default function useAcquisitionEntryOptions(
  itemId: string,
  enabled: boolean,
  canReadEntries: boolean,
) {
  const [result, setResult] = useState<{
    key: string;
    items: (EntryItemView & { label: string })[];
    error: string;
  }>({ key: "", items: [], error: "" });
  useEffect(() => {
    if (!enabled || !itemId) return;
    const controller = new AbortController();
    async function load() {
      const response = await fetch(
        `/api/v1/entry_items?item_id=${encodeURIComponent(itemId)}`,
        {
          credentials: "same-origin",
          cache: "no-store",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        },
      );
      if (!response.ok) throw new Error();
      const items: unknown = await response.json();
      if (!Array.isArray(items) || !items.every(isEntryItem)) throw new Error();
      const pending = items.filter(
        (item) => !item.voided_at && item.outcome === "pending",
      );
      const labels = new Map<string, string>();
      const searchTerms = new Map<string, string[]>();
      if (canReadEntries) {
        await Promise.all(
          [...new Set(pending.map((item) => item.entry_id))].map(async (id) => {
            try {
              const entryResponse = await fetch(
                `/api/v1/entry_records/${encodeURIComponent(id)}`,
                {
                  credentials: "same-origin",
                  cache: "no-store",
                  signal: AbortSignal.any([
                    controller.signal,
                    AbortSignal.timeout(15000),
                  ]),
                },
              );
              if (!entryResponse.ok) return;
              const entry: unknown = await entryResponse.json();
              if (isEntryRecord(entry)) {
                searchTerms.set(id, recordSearchTerms(entry));
                labels.set(
                  id,
                  `${entry.entry_number} · ${entry.title || "Sem título"} · ${entryStatusLabels[entry.status]}`,
                );
              }
            } catch {
              /* Keep the link selectable if its entry details are unavailable. */
            }
          }),
        );
      }
      if (!controller.signal.aborted)
        setResult({
          key: itemId,
          items: pending.map((item) => ({
            ...item,
            searchTerms: [
              ...recordSearchTerms(item),
              ...(searchTerms.get(item.entry_id) ?? []),
            ],
            label: labels.get(item.entry_id) ?? `Entrada ${item.entry_id}`,
          })),
          error: "",
        });
    }
    void load().catch(() => {
      if (!controller.signal.aborted)
        setResult({
          key: itemId,
          items: [],
          error:
            "Não foi possível consultar as entradas deste item. O vínculo atual será preservado.",
        });
    });
    return () => controller.abort();
  }, [itemId, enabled, canReadEntries]);
  return {
    items: result.key === itemId ? result.items : [],
    ready: enabled && !!itemId && result.key === itemId && !result.error,
    error: result.key === itemId ? result.error : "",
  };
}
