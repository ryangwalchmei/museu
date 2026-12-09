import { useEffect, useState } from "react";
import { isExhibition, type ExhibitionView } from "lib/admin/exhibitions";

export default function useLoanExhibitions(enabled: boolean) {
  const [items, setItems] = useState<ExhibitionView[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    async function load() {
      const all: ExhibitionView[] = [];
      for (let offset = 0; ; offset += 100) {
        const response = await fetch(
          `/api/v1/exhibitions?limit=100&offset=${offset}`,
          { credentials: "same-origin", cache: "no-store", signal },
        );
        if (!response.ok) throw new Error();
        const page: unknown = await response.json();
        if (!Array.isArray(page) || !page.every(isExhibition))
          throw new Error();
        all.push(...page);
        if (page.length < 100) break;
      }
      if (!controller.signal.aborted) {
        setItems(all);
        setReady(true);
      }
    }
    void load().catch(() => {
      if (!controller.signal.aborted)
        setError(
          "Não foi possível carregar as exposições. O vínculo atual será preservado.",
        );
    });
    return () => controller.abort();
  }, [enabled]);

  return { items, ready, error };
}
