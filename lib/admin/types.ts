export interface AdminViewer {
  username: string;
  features: string[];
}

export interface AdminPageProps {
  viewer: AdminViewer;
  allowed: boolean;
}

export interface CollectionRecord {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export function canAccessAdmin(features: string[]) {
  return (
    features.includes("read:collections") &&
    ["create:collections", "update:collections", "remove:collections"].some(
      (feature) => features.includes(feature),
    )
  );
}
