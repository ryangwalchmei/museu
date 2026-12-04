import { describe, expect, test } from "@jest/globals";
import {
  canAccessAdmin,
  canAccessAdminFeature,
  canViewMedia,
} from "lib/admin/types";
import {
  createUploadBody,
  formatMediaSize,
  isMediaRecord,
  MAX_MEDIA_BYTES,
  validateMediaFile,
} from "lib/admin/media";

describe("Media administration", () => {
  test("allows internal read while checking each management permission", () => {
    expect(canViewMedia(["read:media:public", "create:media"])).toBe(false);
    expect(canViewMedia(["read:media"])).toBe(true);
    expect(canViewMedia(["create:media"])).toBe(false);
    expect(canAccessAdmin(["read:media", "create:media"])).toBe(true);
    expect(
      canAccessAdminFeature(["read:media", "create:media"], "read:media"),
    ).toBe(true);
    expect(
      canAccessAdminFeature(["read:media", "create:media"], "create:media"),
    ).toBe(true);
    expect(
      canAccessAdminFeature(["read:media", "create:media"], "update:media"),
    ).toBe(false);
    expect(
      canAccessAdminFeature(["read:media", "create:media"], "delete:media"),
    ).toBe(false);
    expect(
      canAccessAdminFeature(["read:media", "create:media"], "read:materials"),
    ).toBe(false);
    expect(
      canAccessAdminFeature(["read:media", "delete:media"], "delete:media"),
    ).toBe(true);
  });

  test("validates complete internal records instead of accepting the public projection", () => {
    const record = {
      id: "id",
      storage_key: "media/image.png",
      original_filename: "image.png",
      media_type: "image",
      mime_type: "image/png",
      size_bytes: "68",
      checksum_sha256: "a".repeat(64),
      width_px: 1,
      height_px: 1,
      duration_seconds: null,
      creator_agent_id: null,
      captured_at: null,
      credit_line: null,
      rights_statement: null,
      license_uri: null,
      publication_allowed: false,
      created_at: "2026-12-03",
      updated_at: "2026-12-03",
      deleted_at: null,
    };
    expect(isMediaRecord(record)).toBe(true);
    expect(isMediaRecord({ ...record, storage_key: undefined })).toBe(false);
    expect(isMediaRecord({ ...record, publication_allowed: "false" })).toBe(
      false,
    );
    expect(isMediaRecord({ ...record, media_type: "document" })).toBe(false);
    expect(isMediaRecord({ ...record, size_bytes: "NaN" })).toBe(false);
    expect(isMediaRecord({ ...record, width_px: -1 })).toBe(false);
    expect(isMediaRecord({ ...record, captured_at: 123 })).toBe(false);
  });

  test("validates required, empty, oversized and unsupported files before upload", () => {
    expect(validateMediaFile(null)).toBe("Selecione um arquivo para enviar.");
    expect(validateMediaFile({ size: 0, type: "image/png" })).toBe(
      "O arquivo está vazio. Selecione outro arquivo.",
    );
    expect(
      validateMediaFile({ size: MAX_MEDIA_BYTES + 1, type: "video/mp4" }),
    ).toBe("O arquivo excede o limite de 50 MB.");
    expect(validateMediaFile({ size: 100, type: "application/pdf" })).toBe(
      "Selecione uma imagem, um áudio ou um vídeo.",
    );
    expect(
      validateMediaFile({ size: MAX_MEDIA_BYTES, type: "video/mp4" }),
    ).toBe("");
    expect(validateMediaFile({ size: 100, type: "audio/wav" })).toBe("");
    expect(validateMediaFile({ size: 100, type: "" })).toBe("");
  });

  test("sends real file bytes and string booleans in multipart without editable technical metadata", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "flora.png", {
      type: "image/png",
    });
    const data = createUploadBody(file, {
      original_filename: "must-not-override.png",
      captured_at: null,
      credit_line: "Museu Flora",
      rights_statement: null,
      license_uri: null,
      publication_allowed: false,
    });
    const uploaded = data.get("file") as File;
    expect(uploaded.name).toBe("flora.png");
    expect(new Uint8Array(await uploaded.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3]),
    );
    expect(data.get("publication_allowed")).toBe("false");
    expect(data.get("captured_at")).toBe("");
    expect(data.get("credit_line")).toBe("Museu Flora");
    expect(data.has("original_filename")).toBe(false);
    expect(data.has("creator_agent_id")).toBe(false);
    expect(data.has("storage_key")).toBe(false);
  });

  test("sends explicit creator removal and publication permission", () => {
    const data = createUploadBody(new File(["bytes"], "flora.png"), {
      creator_agent_id: null,
      captured_at: null,
      credit_line: null,
      rights_statement: null,
      license_uri: null,
      publication_allowed: true,
    });
    expect(data.get("creator_agent_id")).toBe("");
    expect(data.get("publication_allowed")).toBe("true");
  });

  test("formats PostgreSQL bigint sizes without displaying NaN", () => {
    expect(formatMediaSize("68")).toBe("68 B");
    expect(formatMediaSize("1024")).toBe("1 KB");
    expect(formatMediaSize(MAX_MEDIA_BYTES)).toBe("50 MB");
    expect(formatMediaSize("invalid")).toBe("—");
  });
});
