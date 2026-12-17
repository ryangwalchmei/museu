import { recordSearchTerms } from "lib/admin/option-search";
import { useEffect, useState } from "react";

type Option = { id: string; label: string };

export default function useEntryOptions(
  canReadAgents: boolean,
  canReadDocuments: boolean,
) {
  const [agents, setAgents] = useState<Option[]>([]);
  const [documents, setDocuments] = useState<Option[]>([]);
  const [agentsReady, setAgentsReady] = useState(false);
  const [documentsReady, setDocumentsReady] = useState(false);
  const [error, setError] = useState("");

  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    async function load(path: string, label: "name" | "title") {
      const response = await fetch(path, {
        credentials: "same-origin",
        cache: "no-store",
        signal,
      });
      if (!response.ok) throw new Error();
      const data: unknown = await response.json();
      if (
        !Array.isArray(data) ||
        !data.every(
          (item) =>
            typeof item?.id === "string" && typeof item?.[label] === "string",
        )
      )
        throw new Error();
      return data.map((item) => ({
        id: item.id as string,
        searchTerms: recordSearchTerms(item),
        label: item[label] as string,
      }));
    }
    if (canReadAgents)
      void load("/api/v1/agents?include_inactive=false", "name")
        .then((data) => {
          if (!controller.signal.aborted) {
            setAgents(data);
            setAgentsReady(true);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setError(
              "Não foi possível carregar as opções. Os vínculos atuais foram preservados. Tente carregar as opções novamente.",
            );
        });
    if (canReadDocuments)
      void load("/api/v1/documents", "title")
        .then((data) => {
          if (!controller.signal.aborted) {
            setDocuments(data);
            setDocumentsReady(true);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setError(
              "Não foi possível carregar as opções. Os vínculos atuais foram preservados. Tente carregar as opções novamente.",
            );
        });
    return () => controller.abort();
  }, [canReadAgents, canReadDocuments, version]);

  return {
    agents,
    documents,
    agentsReady,
    documentsReady,
    error,
    reload: () => {
      setError("");
      setVersion((value) => value + 1);
    },
  };
}
