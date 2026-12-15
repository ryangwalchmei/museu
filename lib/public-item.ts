import type { CollectionItem } from "models/core/collection-item";

export type PublicItem = Pick<
  CollectionItem,
  | "id"
  | "record_code"
  | "title"
  | "object_name"
  | "description"
  | "historical_context"
  | "provenance_summary"
  | "production_start_year"
  | "production_end_year"
  | "production_date_description"
  | "production_place"
  | "inscriptions"
>;

export type ItemLinkPageProps =
  | { statusCode: 403 | 404; authenticated: boolean; returnPath: string | null }
  | {
      item: PublicItem;
      shareUrl: string;
      authenticated: boolean;
      media: PublicItemMedia[];
    };

export type PublicItemMedia = {
  id: string;
  type: "image" | "video" | "audio";
  caption: string | null;
  alt: string;
  credit: string | null;
  rights: string | null;
  licenseUrl: string | null;
  src: string;
};
