import { useEffect, useState } from "react";

type Option = { id: string; name: string };

export default function useDocumentOptions(
  canReadAgents: boolean,
  canReadLocations: boolean,
) {
  const [agents, setAgents] = useState<Option[]>([]);
  const [locations, setLocations] = useState<Option[]>([]);
  const [agentsReady, setAgentsReady] = useState(false);
  const [locationsReady, setLocationsReady] = useState(false);
  const [agentsError, setAgentsError] = useState("");
  const [locationsError, setLocationsError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(15000),
    ]);
    async function load(path: string): Promise<Option[]> {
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
            typeof item?.id === "string" && typeof item?.name === "string",
        )
      )
        throw new Error();
      return data;
    }
    if (canReadAgents)
      void load("/api/v1/agents?include_inactive=true")
        .then((data) => {
          if (!controller.signal.aborted) {
            setAgents(data);
            setAgentsReady(true);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setAgentsError(
              "Não foi possível carregar os autores. O vínculo atual será preservado.",
            );
        });
    if (canReadLocations)
      void load("/api/v1/locations")
        .then((data) => {
          if (!controller.signal.aborted) {
            setLocations(data);
            setLocationsReady(true);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setLocationsError(
              "Não foi possível carregar as localizações. O vínculo atual será preservado.",
            );
        });
    return () => controller.abort();
  }, [canReadAgents, canReadLocations]);
  return {
    agents,
    locations,
    agentsReady,
    locationsReady,
    agentsError,
    locationsError,
  };
}
