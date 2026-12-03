import { describe, expect, test } from "@jest/globals";
import authorization from "models/authorization";
import type { Media } from "models/core/media";

const media: Media = {
  id: "9e3d85ea-94a1-428b-8661-1c1c6bb1cf71",
  storage_key: "media/fotografia.png",
  original_filename: "fotografia.png",
  media_type: "image",
  mime_type: "image/png",
  size_bytes: "68",
  checksum_sha256: "a".repeat(64),
  width_px: 1,
  height_px: 1,
  duration_seconds: null,
  creator_agent_id: null,
  captured_at: null,
  credit_line: "Museu Flora",
  rights_statement: null,
  license_uri: null,
  publication_allowed: true,
  created_at: new Date("2026-12-03T00:00:00.000Z"),
  updated_at: new Date("2026-12-03T00:00:00.000Z"),
  deleted_at: null,
};

const publicMedia = {
  id: media.id,
  original_filename: "fotografia.png",
  media_type: "image",
  mime_type: "image/png",
  size_bytes: "68",
  width_px: 1,
  height_px: 1,
  duration_seconds: null,
  creator_agent_id: null,
  captured_at: null,
  credit_line: "Museu Flora",
  rights_statement: null,
  license_uri: null,
};

describe("Media output authorization", () => {
  test("Serialize every internal list item and preserve its order", () => {
    const user = { features: ["read:media"] };
    const secondMedia = {
      ...media,
      id: "3b217e4f-bcb5-4a50-8da7-d704e9025d9b",
      publication_allowed: false,
    };

    const result = authorization.filterOutput(user, "read:media", [
      { ...secondMedia, unexpected_field: "omit" },
      { ...media, unexpected_field: "omit" },
    ]);

    expect(result).toEqual([secondMedia, media]);
  });

  test("Return an empty array for an empty internal list", () => {
    const user = { features: ["read:media"] };

    const result = authorization.filterOutput(user, "read:media", []);

    expect(result).toEqual([]);
  });

  test("Keep the complete single-media response", () => {
    const user = { features: ["read:media"] };

    const result = authorization.filterOutput(user, "read:media", {
      ...media,
      unexpected_field: "omit",
    });

    expect(result).toEqual(media);
  });

  test("Remove internal fields from every public list item", () => {
    const user = { features: ["read:media:public"] };
    const secondId = "3b217e4f-bcb5-4a50-8da7-d704e9025d9b";

    const result = authorization.filterOutput(user, "read:media:public", [
      { ...media, id: secondId, unexpected_field: "omit" },
      { ...media, unexpected_field: "omit" },
    ]);

    expect(result).toEqual([{ ...publicMedia, id: secondId }, publicMedia]);
  });

  test("Return an empty array for an empty public list", () => {
    const user = { features: ["read:media:public"] };

    const result = authorization.filterOutput(user, "read:media:public", []);

    expect(result).toEqual([]);
  });

  test("Keep the public single-media response without internal fields", () => {
    const user = { features: ["read:media:public"] };

    const result = authorization.filterOutput(user, "read:media:public", media);

    expect(result).toEqual(publicMedia);
  });
});
