import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  test,
} from "@jest/globals";
import { ForbiddenError, NotFoundError, ServiceError } from "infra/errors";
import storage from "infra/storage";
import itemMedia, { type ItemMedia } from "models/core/item-media";
import media, { type Media } from "models/core/media";
import {
  publicItemMedia,
  publicItemMediaDownload,
} from "lib/public-item-media";

const viewer = {
  features: [
    "read:collection_items:public",
    "read:item_media:public",
    "read:media:public",
  ],
};
const link = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  item_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  media_asset_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  caption: "Recipiente cerâmico",
  alt_text: "Recipiente de barro com duas alças",
  is_public: true,
  is_cover: false,
  position: 0,
} as ItemMedia;
const asset = {
  id: link.media_asset_id,
  storage_key: "private-storage-key",
  original_filename: "internal-filename.jpg",
  checksum_sha256: "private-checksum",
  media_type: "image",
  publication_allowed: true,
  credit_line: "Museu Flora",
  rights_statement: "Uso autorizado",
  license_uri: "https://creativecommons.org/licenses/by/4.0/",
} as Media;

beforeEach(() => {
  jest.spyOn(itemMedia, "listAll").mockResolvedValue([link]);
  jest.spyOn(itemMedia, "findOneById").mockResolvedValue(link);
  jest.spyOn(media, "findOneById").mockResolvedValue(asset);
  jest
    .spyOn(storage, "getTempUrlDownload")
    .mockResolvedValue("https://storage.example/signed");
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe("Media on public item links", () => {
  test("exposes only display metadata and a link-bound URL", async () => {
    const result = await publicItemMedia(link.item_id, viewer);
    expect(itemMedia.listAll).toHaveBeenCalledWith({
      item_id: link.item_id,
      publicOnly: true,
    });
    expect(result).toEqual([
      {
        id: link.id,
        type: "image",
        caption: link.caption,
        alt: link.alt_text,
        credit: asset.credit_line,
        rights: asset.rights_statement,
        licenseUrl: asset.license_uri,
        src: `/api/v1/item_media/${link.id}/public-download`,
      },
    ]);
    expect(JSON.stringify(result)).not.toMatch(
      /private-storage-key|internal-filename|private-checksum/,
    );
    expect(storage.getTempUrlDownload).not.toHaveBeenCalled();
  });

  test.each(viewer.features)(
    "requires the viewer's %s permission",
    async (missing) => {
      const restricted = {
        features: viewer.features.filter((feature) => feature !== missing),
      };
      await expect(publicItemMedia(link.item_id, restricted)).resolves.toEqual(
        [],
      );
      await expect(
        publicItemMediaDownload(link.id, restricted),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(itemMedia.listAll).not.toHaveBeenCalled();
      expect(itemMedia.findOneById).not.toHaveBeenCalled();
      expect(storage.getTempUrlDownload).not.toHaveBeenCalled();
    },
  );

  test("banned accounts cannot open media through a public link", async () => {
    const banned = { features: [...viewer.features, "banned"] };
    await expect(publicItemMedia(link.item_id, banned)).resolves.toEqual([]);
    await expect(
      publicItemMediaDownload(link.id, banned),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(storage.getTempUrlDownload).not.toHaveBeenCalled();
  });

  test.each([
    viewer,
    { features: ["read:collection_items", "read:item_media", "read:media"] },
  ])(
    "rechecks public visibility even for internal readers: %o",
    async (reader) => {
      await expect(publicItemMediaDownload(link.id, reader)).resolves.toBe(
        "https://storage.example/signed",
      );
      expect(itemMedia.findOneById).toHaveBeenCalledWith(link.id, true);
      expect(storage.getTempUrlDownload).toHaveBeenCalledWith(
        asset.storage_key,
        60,
      );
    },
  );

  test("withdrawn, private, inactive or deleted links never receive a signed URL", async () => {
    jest.spyOn(itemMedia, "findOneById").mockRejectedValue(new NotFoundError());
    await expect(
      publicItemMediaDownload(link.id, viewer),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(media.findOneById).not.toHaveBeenCalled();
    expect(storage.getTempUrlDownload).not.toHaveBeenCalled();
  });

  test("rechecks file authorization after loading its link", async () => {
    jest
      .spyOn(media, "findOneById")
      .mockResolvedValue({ ...asset, publication_allowed: false });
    await expect(publicItemMedia(link.item_id, viewer)).resolves.toEqual([]);
    await expect(
      publicItemMediaDownload(link.id, viewer),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(storage.getTempUrlDownload).not.toHaveBeenCalled();
  });

  test("omits files removed between the link and file queries", async () => {
    jest.spyOn(media, "findOneById").mockRejectedValue(new NotFoundError());
    await expect(publicItemMedia(link.item_id, viewer)).resolves.toEqual([]);
  });

  test("preserves unexpected failures", async () => {
    const error = new ServiceError();
    jest.spyOn(media, "findOneById").mockRejectedValue(error);
    await expect(publicItemMedia(link.item_id, viewer)).rejects.toBe(error);
  });

  test("shows the cover first while preserving the order of other media", async () => {
    jest
      .spyOn(itemMedia, "listAll")
      .mockResolvedValue([
        link,
        { ...link, id: "cover", is_cover: true },
        { ...link, id: "last" },
      ]);
    expect(
      (await publicItemMedia(link.item_id, viewer)).map((entry) => entry.id),
    ).toEqual(["cover", link.id, "last"]);
  });

  test.each(["javascript:alert(1)", "data:text/html,test", "invalid"])(
    "does not render unsafe license links: %s",
    async (license) => {
      jest
        .spyOn(media, "findOneById")
        .mockResolvedValue({ ...asset, license_uri: license });
      expect(await publicItemMedia(link.item_id, viewer)).toMatchObject([
        { licenseUrl: null },
      ]);
    },
  );
});
