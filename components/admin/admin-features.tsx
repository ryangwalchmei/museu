import { createContext, useContext } from "react";

export const AdminFeaturesContext = createContext<string[]>([]);
export const useAdminFeatures = () => useContext(AdminFeaturesContext);

export const HierarchyExclusionsContext = createContext<
  Record<string, string[]>
>({});
