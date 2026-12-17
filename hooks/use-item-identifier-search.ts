import { useEffect, useState } from "react";

export default function useItemIdentifierSearch(enabled: boolean) {
  const [terms, setTerms] = useState<Map<string, string[]>>(new Map());
  const [error, setError] = useState("");
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function load() {
      const response = await fetch("/api/v1/item_identifiers", {
        credentials: "same-origin",
        cache: "no-store",
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(15000),
        ]),
      });
      if (!response.ok) throw new Error();
      const data: unknown = await response.json();
      if (
        !Array.isArray(data) ||
        !data.every(
          (row) =>
            typeof row?.id === "string" &&
            typeof row?.item_id === "string" &&
            typeof row?.value === "string",
        )
      )
        throw new Error();
      const next = new Map<string, string[]>();
      for (const row of data) {
        const values = next.get(row.item_id) ?? [];
        values.push(row.id, row.value);
        next.set(row.item_id, values);
      }
      if (!controller.signal.aborted) {
        setTerms(next);
        setError("");
      }
    }
    void load().catch(() => {
      if (!controller.signal.aborted) {
        setTerms(new Map());
        setError(
          "Não foi possível consultar os identificadores adicionais. A busca pelos dados do catálogo continua disponível. Feche e reabra as sugestões para tentar novamente.",
        );
      }
    });
    return () => controller.abort();
  }, [enabled]);
  return {
    terms: enabled ? terms : new Map<string, string[]>(),
    error: enabled ? error : "",
  };
}
