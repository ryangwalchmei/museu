import { ForbiddenError, NotFoundError } from "infra/errors";
import storage from "infra/storage";
import authorization from "models/authorization";
import itemMedia from "models/core/item-media";
import media from "models/core/media";
import type { ItemLinkViewer } from "lib/item-link-viewer";
import type { PublicItemMedia } from "lib/public-item";

function canReadPublicMedia(viewer: ItemLinkViewer) {
  return ["collection_items", "item_media", "media"].every(
    (entity) =>
      authorization.can(viewer, `read:${entity}`) ||
      authorization.can(viewer, `read:${entity}:public`),
  );
}

function safeLicenseUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export async function publicItemMedia(
  itemId: string,
  viewer: ItemLinkViewer,
): Promise<PublicItemMedia[]> {
  if (!canReadPublicMedia(viewer)) return [];
  const links = await itemMedia.listAll({ item_id: itemId, publicOnly: true });
  const ordered = [...links].sort(
    (a, b) => Number(b.is_cover) - Number(a.is_cover),
  );
  const entries = await Promise.all(
    ordered.map(async (link): Promise<PublicItemMedia | null> => {
      try {
        const asset = await media.findOneById(link.media_asset_id);
        // The file may have been withdrawn after the public-link query.
        if (!asset.publication_allowed) return null;
        return {
          id: link.id,
          type: asset.media_type,
          caption: link.caption,
          alt: link.alt_text || link.caption || "Mídia do acervo",
          credit: asset.credit_line,
          rights: asset.rights_statement,
          licenseUrl: safeLicenseUrl(asset.license_uri),
          src: `/api/v1/item_media/${link.id}/public-download`,
        };
      } catch (error) {
        if (error instanceof NotFoundError) return null;
        throw error;
      }
    }),
  );
  return entries.filter((entry): entry is PublicItemMedia => entry !== null);
}

export async function publicItemMediaDownload(
  linkId: string,
  viewer: ItemLinkViewer,
) {
  if (!canReadPublicMedia(viewer)) throw new ForbiddenError();
  // publicOnly checks item visibility, the link, the file and accessible alt text.
  // It applies even to internal readers using this public endpoint.
  const link = await itemMedia.findOneById(linkId, true);
  const asset = await media.findOneById(link.media_asset_id);
  if (!asset.publication_allowed) throw new NotFoundError();
  return storage.getTempUrlDownload(asset.storage_key, 60);
}
