import type { LocationRecord } from "./types";
export { getParentOptions as getLocationParentOptions } from "./hierarchy";

export const locationTypeLabels: Record<
  LocationRecord["location_type"],
  string
> = {
  building: "Prédio",
  floor: "Andar",
  room: "Sala",
  area: "Área",
  cabinet: "Armário",
  shelf: "Prateleira",
  drawer: "Gaveta",
  box: "Caixa",
  display_case: "Vitrine",
  external: "Local externo",
  other: "Outro",
};
